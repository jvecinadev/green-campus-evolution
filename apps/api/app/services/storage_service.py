import hashlib
import io
import uuid
from pathlib import Path

from fastapi import status
from PIL import Image, ImageOps, UnidentifiedImageError

from app.core.config import settings
from app.core.exceptions import ProblemException

# FR-LOG-06: Max 50 megapixels to defeat decompression bombs
Image.MAX_IMAGE_PIXELS = 50_000_000
MIN_IMAGE_DIMENSION = 320
MAX_LONG_EDGE_PX = 1920

JPEG_MAGIC = b"\xff\xd8\xff"
PNG_MAGIC = b"\x89PNG\r\n\x1a\n"


def validate_and_sanitize_photo(file_bytes: bytes) -> tuple[bytes, str, str]:
    """
    Implements FR-LOG-06 & FR-LOG-07:
    1. Enforces <= 5 MiB limit (HTTP 413).
    2. Verifies true JPEG/PNG magic signature regardless of declared MIME/ext.
    3. Decodes image, checks <= 50MP and min dimension >= 320px.
    4. Strips all EXIF/metadata and downscales so long edge <= 1,920px.
    5. Computes SHA-256 digest of the sanitized image.
    Returns (sanitized_bytes, extension, sha256_hex).
    """
    if len(file_bytes) == 0:
        raise ProblemException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded photograph file is empty.",
            code="EMPTY_FILE",
        )

    if len(file_bytes) > settings.MAX_FILE_SIZE_BYTES:
        raise ProblemException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail="Photograph exceeds the maximum allowed size of 5 MiB.",
            code="PAYLOAD_TOO_LARGE",
        )

    # Check binary file signature (magic bytes)
    if not (file_bytes.startswith(JPEG_MAGIC) or file_bytes.startswith(PNG_MAGIC)):
        raise ProblemException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid file signature. Only genuine JPEG and PNG photographs are accepted.",
            code="INVALID_IMAGE_FORMAT",
        )

    try:
        with Image.open(io.BytesIO(file_bytes)) as img:
            img_format = (img.format or "").upper()
            if img_format not in ("JPEG", "PNG"):
                raise ProblemException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Unsupported image format. Only JPEG and PNG are allowed.",
                    code="INVALID_IMAGE_FORMAT",
                )

            width, height = img.size
            if width * height > 50_000_000:
                raise ProblemException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Image exceeds the maximum 50 megapixel limit.",
                    code="IMAGE_TOO_LARGE",
                )
            if width < MIN_IMAGE_DIMENSION or height < MIN_IMAGE_DIMENSION:
                raise ProblemException(
                    status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                    detail=f"Image dimensions ({width}x{height}) are below the minimum {MIN_IMAGE_DIMENSION}x{MIN_IMAGE_DIMENSION} pixels.",
                    code="IMAGE_TOO_SMALL",
                )

            # Apply EXIF orientation before stripping EXIF metadata
            clean_img = ImageOps.exif_transpose(img)

            # Downscale if long edge > 1920px (FR-LOG-07)
            if max(clean_img.size) > MAX_LONG_EDGE_PX:
                clean_img.thumbnail(
                    (MAX_LONG_EDGE_PX, MAX_LONG_EDGE_PX), Image.Resampling.LANCZOS
                )

            out_buf = io.BytesIO()
            if img_format == "JPEG":
                if clean_img.mode not in ("RGB", "L"):
                    clean_img = clean_img.convert("RGB")
                # Saving without exif parameter strips all EXIF metadata
                clean_img.save(out_buf, format="JPEG", quality=88, optimize=True)
                ext = ".jpg"
            else:
                # Re-encode PNG without text/ancillary chunks
                clean_ without_meta = Image.new(clean_img.mode, clean_img.size)
                clean_without_meta.putdata(list(clean_img.getdata()))
                clean_without_meta.save(out_buf, format="PNG", optimize=True)
                ext = ".png"

            sanitized_bytes = out_buf.getvalue()

    except ProblemException:
        raise
    except (UnidentifiedImageError, Image.DecompressionBombError, OSError) as exc:
        raise ProblemException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Photograph could not be decoded safely: {exc}",
            code="CORRUPT_IMAGE",
        )

    # Compute SHA-256 digest (FR-LOG-07)
    sha256_hex = hashlib.sha256(sanitized_bytes).hexdigest()
    return sanitized_bytes, ext, sha256_hex


class StorageService:
    """
    Section 4.8.5 Storage Interface:
    Exposes store, resolve_path, and delete operations outside public directories.
    """

    def __init__(self, base_dir: Path | None = None) -> None:
        self.base_dir = base_dir or settings.STORAGE_DIR

    @property
    def photos_dir(self) -> Path:
        path = self.base_dir / "photos"
        path.mkdir(parents=True, exist_ok=True)
        return path

    def store_photo(self, image_bytes: bytes, ext: str) -> str:
        """Store sanitized image under a random server-generated filename."""
        filename = f"{uuid.uuid4().hex}{ext}"
        full_path = self.photos_dir / filename
        full_path.write_bytes(image_bytes)
        return filename

    def get_photo_path(self, photo_path: str) -> Path:
        """Resolve stored photo filename to disk path."""
        clean_name = Path(photo_path).name
        candidate = self.photos_dir / clean_name
        if candidate.exists():
            return candidate
        # Fallback for mock seed paths inside /uploads
        fallback = settings.UPLOAD_DIR / clean_name
        return fallback

    def delete_photo(self, photo_path: str) -> None:
        target = self.get_photo_path(photo_path)
        if target.exists():
            target.unlink()


storage_service = StorageService()