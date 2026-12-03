import { ActivityType, AIBand, GardenStage, LearnerRank } from "@/lib/constants";

export type UserRole = "LEARNER" | "OFFICER" | "ADMIN";
export type LogStatus = "PENDING" | "VERIFIED" | "REJECTED";

export interface CsvRowError {
  row: number;
  username?: string | null;
  field?: string | null;
  message?: string;
  error?: string;
}

export interface ProblemDetails {
  type?: string;
  title: string;
  status: number;
  detail?: string;
  instance?: string;
  code?: string;
  errors?: CsvRowError[];
}

export interface UserMe {
  id: number;
  user_id?: number;
  username: string;
  full_name: string;
  role: UserRole;
  must_change_password: boolean;
  section_id: number | null;
  section_name?: string | null;
  assigned_section_ids?: number[];
  is_active: boolean;
}

export interface EcoProfile {
  user_id: number;
  username: string;
  full_name: string;
  section_id: number | null;
  section_name: string | null;
  total_points: number;
  rank: LearnerRank;
  current_rank?: LearnerRank;
  verified_logs_count: number;
  pending_logs_count: number;
  endorsements_received: number;
  endorsements_received_count?: number;
}

export interface EcoLog {
  id: number;
  log_id?: number;
  learner_id: number;
  learner_name?: string;
  learner_full_name?: string;
  learner_username?: string;
  section_id: number;
  section_name?: string;
  activity_type: ActivityType;
  activity_date: string;
  description: string | null;
  points: number;
  points_value?: number;
  points_awarded?: number;
  status: LogStatus;
  ai_score: number | null;
  ai_confidence_score?: number | null;
  ai_band?: AIBand | null;
  ai_confidence_band?: AIBand | null;
  is_duplicate_flag?: boolean;
  is_duplicate?: boolean;
  duplicate_of_log_id?: number | null;
  rejection_reason?: string | null;
  rejection_note?: string | null;
  reviewed_by_name?: string | null;
  reviewed_at?: string | null;
  created_at: string;
  submitted_at?: string;
  elapsed_hours?: number;
  elapsed_time_label?: string;
  endorsement_count?: number;
  endorsements_count?: number;
  has_endorsed?: boolean;
  endorsed_by_me?: boolean;
  thumbnail_url?: string | null;
  photo_url?: string | null;
}

export interface PaginatedLogsResponse {
  items: EcoLog[];
  total: number;
  limit: number;
  offset: number;
}

export interface SignedPhotoResponse {
  url: string;
  signed_url?: string;
  photo_url?: string;
  expires_at?: string;
  expires_in_seconds?: number;
}

export interface BulkApproveFailure {
  log_id: number;
  reason: string;
  code?: string;
}

export interface BulkApproveResponse {
  approved_ids: number[];
  failed: BulkApproveFailure[];
}

export interface EndorsementAllowance {
  remaining: number;
  remaining_today?: number;
  daily_limit: number;
  used_today: number;
}

export interface SectionGardenState {
  section_id: number;
  section_name: string;
  total_points: number;
  garden_stage: GardenStage;
  next_stage: GardenStage | null;
  points_to_next_stage: number;
  progress_percentage: number;
}

export interface LeaderboardEntry {
  rank_position: number;
  rank?: number;
  learner_id: number;
  user_id?: number;
  full_name: string;
  username?: string;
  learner_rank: LearnerRank;
  current_rank?: LearnerRank;
  total_points: number;
  verified_logs_count: number;
}

export interface NotificationItem {
  id: number;
  title: string;
  message: string;
  is_read: boolean;
  created_at: string;
  link?: string | null;
}

export interface NotificationsResponse {
  items: NotificationItem[];
  unread_count: number;
}

export interface AdminDashboardData {
  total_users: number;
  active_learners: number;
  total_points: number;
  pending_logs: number;
  ai_metrics: {
    evaluated_count: number;
    high_confidence_overrides: number;
    override_rate_pct?: number;
    unavailable_count?: number;
  };
  activity_breakdown: Array<{
    activity_type: ActivityType;
    count: number;
    points: number;
  }>;
}

export interface CertificatePreviewItem {
  rank: number;
  section_id: number;
  section_name: string;
  grade_level: number;
  total_points: number;
  active_learners: number;
  points_per_learner: number;
}

export interface GeneratedCertificate {
  id: number;
  section_id: number;
  section_name: string;
  period_month: string;
  ranking_basis: "TOTAL_POINTS" | "PER_LEARNER";
  rank_position: number;
  total_points: number;
  revision: number;
  created_at: string;
}

export interface VerificationQueueItem {
  log_id?: number;
  id?: number;
  user_id?: string;
  learner_id?: number | string;

  submitter_name?: string | null;
  submitter_username?: string | null;
  learner_name?: string | null;
  full_name?: string | null;

  section_id?: number;
  section_name?: string | null;
  activity_type: ActivityType;

  points_value?: number | null;
  points_awarded?: number | null;
  points?: number | null;

  description?: string | null;
  photo_url?: string | null;
  activity_date?: string;
  status?: LogStatus;

  ai_status?: string | null;
  ai_confidence?: number | null;
  ai_confidence_score?: number | null;
  ai_score?: number | null;
  ai_band?: AIBand | null;

  is_duplicate_photo?: boolean;
  is_duplicate_flag?: boolean;
  is_duplicate?: boolean;
  duplicate_of_log_id?: number | null;
  is_overdue?: boolean;

  created_at?: string;
  submitted_at?: string;
  elapsed_hours?: number;
}

export interface VerificationQueueResponse {
  items: VerificationQueueItem[];
  total: number;
  limit: number;
  offset: number;
}