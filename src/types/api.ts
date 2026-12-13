export interface User {
  id: number;
  name: string;
  email: string;
  phone_wa?: string;
  domicile_province?: string;
  domicile_city?: string;
  education_level?: string;
  alma_mater?: string;
  study_program?: string;
  graduation_year?: number;
  target_instansi?: string;
  target_jabatan?: string;
  onboarding_step?: "profile" | "target_formation" | "completed";
  onboarding_completed_at?: string | null;
  avatar_url?: string;
  role?: string;
  is_active?: boolean;
  created_at?: string;
}

export interface FormationItem {
  id: number;
  external_id: string;
  instansi: string;
  jenis_pengadaan: string;
  jenis_formasi: string;
  nama_jabatan: string;
  group_pendidikan: string;
  nama_pendidikan: string;
  lokasi_formasi: string;
  jumlah: number;
}

export interface FormationListResponse {
  formations: FormationItem[];
  total: number;
  page: number;
  per_page: number;
}

export interface AdminUserStats {
  total_users: number;
  active_users: number;
  inactive_users: number;
  admin_users: number;
}

export interface AdminUsersResponse {
  users: User[];
  total: number;
  page: number;
  per_page: number;
  stats: AdminUserStats;
}

export interface AllowedEmailItem {
  id: number;
  email: string;
  note: string;
  created_at: string;
}

export interface RegistrationSettingsResponse {
  registration_mode: "open" | "allowlist";
  allowed_emails: AllowedEmailItem[];
}

export interface AdminQuestionOption {
  key: string;
  text: string;
  images: string[];
  score_weight: number;
}

export interface AdminQuestionReportItem {
  id: number;
  question_id: number;
  reason: string;
  notes: string;
  status: "open" | "resolved" | "dismissed";
  created_at: string;
  updated_at: string;
  reporter: {
    id: number;
    name: string;
    email: string;
  };
  question: {
    id: number;
    subtest: string;
    question_text: string;
    question_images: string[];
    explanation_text: string;
    has_image_warning: boolean;
    options: AdminQuestionOption[];
  };
}

export interface AdminQuestionReportsResponse {
  reports: AdminQuestionReportItem[];
  total: number;
  page: number;
  per_page: number;
  stats: {
    total: number;
    open: number;
    resolved: number;
    dismissed: number;
  };
}

export interface AuthResponse {
  token: string;
  user: User;
}

export interface SubtestReadiness {
  avg_score: number;
  passing_grade: number;
  ready_percent: number;
}

export interface RecentAttemptItem {
  uuid: string;
  assessment_slug: string;
  assessment_title: string;
  mode: "daily_quiz" | "cat_tryout" | string;
  is_official_ranking: boolean;
  score_twk: number;
  score_tiu: number;
  score_tkp: number;
  score_total: number;
  max_score: number;
  passed_pg: boolean;
  completed_at: string;
}

export interface AssessmentItem {
  slug: string;
  title: string;
  mode: "daily_quiz" | "cat_tryout" | string;
  question_count: number;
  duration_seconds: number;
  pg_twk: number;
  pg_tiu: number;
  pg_tkp: number;
  attempt_count: number;
  active_attempt_uuid?: string | null;
  last_completed_uuid?: string | null;
  official_score?: number | null;
  official_passed_pg?: boolean | null;
}

export interface DashboardResponse {
  total_completed: number;
  total_tryouts: number;
  total_daily_quizzes: number;
  avg_tryout_score: number;
  highest_tryout_score: number;
  passed_count: number;
  material_percent: number;
  material_completed: number;
  material_total: number;
  readiness_twk: SubtestReadiness;
  readiness_tiu: SubtestReadiness;
  readiness_tkp: SubtestReadiness;
  today_daily_quiz?: AssessmentItem | null;
  recent_attempts: RecentAttemptItem[];
}

export interface QuestionOption {
  key: string;
  text: string;
  images?: string[];
  score_weight?: number;
}

export interface ExamQuestion {
  id: number;
  seq_no: number;
  subtest: string;
  category?: string;
  question_text: string;
  question_images?: string[];
  options: QuestionOption[];
  selected_option?: string | null;
  is_doubtful?: boolean;
}

export interface AttemptSession {
  uuid: string;
  assessment_slug: string;
  assessment_title: string;
  mode: string;
  status: "in_progress" | "completed" | string;
  server_now: string;
  expires_at: string;
  duration_seconds: number;
  questions: ExamQuestion[];
}

export interface ReviewQuestion extends ExamQuestion {
  best_option: string;
  score_awarded: number;
  max_score: number;
  explanation_text?: string;
  explanation_images?: string[];
}

export interface ReviewSummary {
  uuid: string;
  assessment_slug: string;
  assessment_title: string;
  mode: string;
  is_official_ranking: boolean;
  score_twk: number;
  score_tiu: number;
  score_tkp: number;
  score_total: number;
  max_score: number;
  pg_twk: number;
  pg_tiu: number;
  pg_tkp: number;
  passed_pg: boolean;
  duration_used_seconds: number;
  completed_at: string;
}

export interface ReviewResponse {
  summary: ReviewSummary;
  questions: ReviewQuestion[];
}

export interface HistoryResponse {
  total: number;
  items: RecentAttemptItem[];
}

export interface LeaderboardEntry {
  rank: number;
  display_name: string;
  is_current_user: boolean;
  score_twk: number;
  score_tiu: number;
  score_tkp: number;
  score_total: number;
  passed_pg: boolean;
  duration_used_seconds: number;
}

export interface LeaderboardResponse {
  assessment_title: string;
  total_participants: number;
  my_rank?: LeaderboardEntry | null;
  entries: LeaderboardEntry[];
}

export interface MaterialItem {
  slug: string;
  subtest: string;
  module_title: string;
  topic_title: string;
  read_minutes: number;
  is_completed: boolean;
}

export interface MaterialsResponse {
  completed_topics: number;
  total_topics: number;
  progress_percent: number;
  items: MaterialItem[];
}

export interface MaterialDetail extends MaterialItem {
  content_markdown: string;
  prev_topic?: { slug: string; topic_title: string } | null;
  next_topic?: { slug: string; topic_title: string } | null;
}

export interface DrillingTopicStat {
  subtest: string;
  category: string;
  count: number;
}

export interface DrillingSessionSummary {
  uuid: string;
  subtest: string;
  category: string;
  source_mode: string;
  question_count: number;
  duration_seconds: number;
  status: "in_progress" | "completed" | string;
  started_at: string;
  expires_at: string;
  submitted_at?: string;
  correct_count: number;
  total_score: number;
  max_score: number;
}

export interface DrillingTopicsResponse {
  total_questions: number;
  subtest_counts: Record<string, number>;
  topics: DrillingTopicStat[];
  recent_sessions: DrillingSessionSummary[];
}

export interface DrillingQuestionOption {
  key: string;
  text: string;
  images?: string[];
}

export interface DrillingQuestionPayload {
  item_id: number;
  question_id: number;
  sort_order: number;
  subtest: string;
  category: string;
  question_text: string;
  question_images?: string[];
  options: DrillingQuestionOption[];
  selected_option?: string | null;
  is_marked_doubt: boolean;
}

export interface DrillingSessionDetail {
  session: DrillingSessionSummary;
  server_time: string;
  remaining_seconds: number;
  questions: DrillingQuestionPayload[];
}

export interface DrillingReviewOption {
  key: string;
  text: string;
  images?: string[];
  score_weight: number;
  is_correct: boolean;
}

export interface DrillingReviewItem {
  sort_order: number;
  question_id: number;
  subtest: string;
  category: string;
  question_text: string;
  question_images?: string[];
  options: DrillingReviewOption[];
  selected_option?: string | null;
  is_marked_doubt: boolean;
  is_correct: boolean;
  score_earned: number;
  explanation_text: string;
  explanation_images?: string[];
}

export interface DrillingCategoryStat {
  category: string;
  subtest: string;
  total: number;
  correct: number;
  answered: number;
  score_earned: number;
  max_score: number;
}

export interface DrillingReviewResponse {
  session: DrillingSessionSummary;
  answered_count: number;
  category_breakdown: DrillingCategoryStat[];
  items: DrillingReviewItem[];
}

export interface AnalyticsSummary {
  completed_sessions: number;
  total_tryouts: number;
  total_daily_quizzes: number;
  total_drilling: number;
  passed_count: number;
  total_questions: number;
  answered_questions: number;
  highest_score: number;
  average_score: number;
  overall_accuracy_pct: number;
  answered_accuracy_pct: number;
  total_study_seconds: number;
  score_delta_pct?: number | null;
  last_activity_at?: string | null;
}

export interface AnalyticsDistribution {
  total_questions: number;
  correct_count: number;
  wrong_count: number;
  unanswered_count: number;
  correct_pct: number;
  wrong_pct: number;
  unanswered_pct: number;
}

export interface AnalyticsSubtestStat {
  subtest: string;
  label: string;
  total: number;
  answered: number;
  correct_count: number;
  score_earned: number;
  max_score: number;
  accuracy_pct: number;
  avg_score: number;
  session_count: number;
}

export interface AnalyticsTopicStat {
  subtest: string;
  category: string;
  total: number;
  answered: number;
  correct: number;
  score_earned: number;
  max_score: number;
  accuracy_pct: number;
}

export interface AnalyticsTrendPoint {
  uuid: string;
  title: string;
  mode: string;
  score: number;
  max_score: number;
  score_pct: number;
  completed_at: string;
}

export interface AnalyticsRecentSession {
  uuid: string;
  title: string;
  mode: string;
  question_count: number;
  score: number;
  max_score: number;
  accuracy_pct: number;
  duration_seconds: number;
  completed_at: string;
  review_route: string;
}

export interface AnalyticsFocusRecommendation {
  has_data: boolean;
  subtest: string;
  category: string;
  accuracy_pct: number;
  title: string;
  message: string;
  action_label: string;
  action_hash: string;
}

export interface AnalyticsResponse {
  scope: string;
  official_only: boolean;
  summary: AnalyticsSummary;
  distribution: AnalyticsDistribution;
  strongest?: AnalyticsSubtestStat | null;
  weakest?: AnalyticsSubtestStat | null;
  focus: AnalyticsFocusRecommendation;
  subtest_stats: AnalyticsSubtestStat[];
  topic_stats: AnalyticsTopicStat[];
  score_trend: AnalyticsTrendPoint[];
  recent_sessions: AnalyticsRecentSession[];
}
