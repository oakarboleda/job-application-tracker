export type ApplicantField =
  | "firstName"
  | "lastName"
  | "email"
  | "phone"
  | "city"
  | "state"
  | "postalCode"
  | "country"
  | "linkedin"
  | "github"
  | "website";

export type ApplicantProfile = Partial<Record<ApplicantField, string>>;

export type JobField =
  | "company"
  | "role"
  | "industry"
  | "location"
  | "status"
  | "interest"
  | "url"
  | "requiredQualifications"
  | "preferredQualifications"
  | "jobDescription"
  | "resumeVersion"
  | "resumeUrl"
  | "dateApplied"
  | "source"
  | "referral"
  | "workMode"
  | "roleFamily"
  | "seniority"
  | "salaryRange"
  | "dateFirstResponse"
  | "rejectionStage"
  | "outcome"
  | "coverLetter"
  | "timeSpentMinutes"
  | "notes";

export type JobEntry = Record<JobField, string>;

export interface JobRecord extends JobEntry {
  id: string;
  /**
   * True only after a generated resume was successfully saved to Google Drive.
   * Gates the “Mark as Applied” action; does not change status by itself.
   */
  resumeSavedToDrive?: boolean;
}

/** One interaction / stage in an application funnel. */
export interface ApplicationEvent {
  eventId: string;
  applicationId: string;
  eventType: string;
  eventDate: string;
  outcome: string;
  notes: string;
}

export interface ResumePrepPayload {
  jobId: string;
  company: string;
  role: string;
  url: string;
  requiredQualifications: string;
  preferredQualifications: string;
  jobDescription: string;
}

/** Hand-off from Prepare resume → Approved selections after a successful match. */
export interface ResumeSelectionsPayload {
  job: ResumePrepPayload;
  requiredText: string;
  preferredText: string;
}

export interface CapturedJob {
  company: string;
  role: string;
  industry: string;
  location: string;
  url: string;
  jobDescription: string;
  requiredQualifications: string;
  preferredQualifications: string;
  descriptionSource: "json-ld" | "readability" | "none";
}
