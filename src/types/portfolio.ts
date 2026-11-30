export interface GeneralSettings {
  id?: string;
  ownerName: string;
  initials: string;
  headline: string;
  introText: string;
  bio: string;
  profileImageUrl: string;
  location: string;
  yearsExperience: number;
  availability: string;
  email: string;
  resumeUrl: string;
  soundEnabledDefault: boolean;
  interests: string[];
  isDemo: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Planet {
  id: string;
  name: string;
  jobTitle: string;
  description: string;
  color: string;
  textureUrl: string;
  orbitRadius: number;
  orbitSpeed: number;
  orbitAngle: number;
  size: number;
  hasRings: boolean;
  visible: boolean;
  order: number;
  highlights: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Project {
  id: string;
  title: string;
  shortDescription: string;
  detailedDescription: string;
  coverImageUrl: string;
  galleryUrls: string[];
  videoUrl: string;
  technologies: string[];
  category: string;
  liveUrl: string;
  githubUrl: string;
  planetId: string;
  featured: boolean;
  published: boolean;
  order: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Experience {
  id: string;
  jobTitle: string;
  company: string;
  employmentType: string;
  location: string;
  startDate: string;
  endDate: string;
  current: boolean;
  responsibilities: string[];
  achievements: string[];
  planetId: string;
  order: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Skill {
  id: string;
  name: string;
  category: string;
  proficiency: number;
  icon: string;
  planetId: string;
  order: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Education {
  id: string;
  institution: string;
  degree: string;
  fieldOfStudy: string;
  startDate: string;
  graduationDate: string;
  description: string;
  order: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Certification {
  id: string;
  title: string;
  issuingOrganization: string;
  issueDate: string;
  credentialUrl: string;
  imageUrl: string;
  order: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SocialLink {
  id: string;
  platform: string;
  label: string;
  url: string;
  order: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PortfolioBundle {
  settings: GeneralSettings;
  planets: Planet[];
  projects: Project[];
  experience: Experience[];
  skills: Skill[];
  education: Education[];
  certifications: Certification[];
  socialLinks: SocialLink[];
  isDemoFallback: boolean;
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}
