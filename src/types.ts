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
  | "resumeVersion";

export type JobEntry = Record<JobField, string>;

export interface JobRecord extends JobEntry {
  id: string;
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
