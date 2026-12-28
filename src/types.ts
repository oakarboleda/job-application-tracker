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

export type ApplicantProfile = Partial<Record<ApplicantField, string | null>>;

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
  | "resumeUrl";

export type JobEntry = Record<JobField, string>;

export interface JobRecord extends JobEntry {
  id: string;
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

export type AutofillEmployment = { id: string; company: string; title: string; location: string };
export type AutofillPayload = { profile: ApplicantProfile; employment?: AutofillEmployment[] };
