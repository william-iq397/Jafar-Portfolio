import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Firestore,
} from 'firebase/firestore';
import { auth, db } from '../firebase';
import {
  DEFAULT_DEMO_BUNDLE,
  EMPTY_PORTFOLIO_BUNDLE,
  DEMO_CERTIFICATIONS,
  DEMO_EDUCATION,
  DEMO_EXPERIENCE,
  DEMO_PLANETS,
  DEMO_PROJECTS,
  DEMO_SETTINGS,
  DEMO_SKILLS,
  DEMO_SOCIAL_LINKS,
} from '../data/demoData';
import {
  OperationType,
  type Certification,
  type Education,
  type Experience,
  type FirestoreErrorInfo,
  type GeneralSettings,
  type Planet,
  type PortfolioBundle,
  type Project,
  type Skill,
  type SocialLink,
} from '../types/portfolio';
import {
  clampString,
  clampStringList,
  generateSlugId,
  isValidHexColor,
  PORTFOLIO_LIMITS,
} from '../utils/validation';

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth?.currentUser?.uid ?? null,
      email: auth?.currentUser?.email ?? null,
      emailVerified: auth?.currentUser?.emailVerified ?? null,
      isAnonymous: auth?.currentUser?.isAnonymous ?? null,
      tenantId: auth?.currentUser?.tenantId ?? null,
      providerInfo:
        auth?.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) ?? [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

function requireDb(): Firestore {
  if (!db) {
    throw new Error('Firebase Firestore is not configured. Please check environment variables.');
  }
  return db;
}

function mapSnapshot<T>(docs: Array<{ id: string; data: () => Record<string, unknown> }>): T[] {
  return docs.map((d) => ({ ...(d.data() as Record<string, unknown>), id: d.id })) as T[];
}

export async function checkAdminDocExists(uid: string): Promise<boolean> {
  if (!db || !uid) return false;
  try {
    const snap = await getDoc(doc(db, 'admins', uid));
    return snap.exists();
  } catch {
    return false;
  }
}

/**
 * Fetches published portfolio content efficiently in one parallel batch.
 * Falls back to clearly labeled placeholder demo data when Firestore is unseeded.
 */
export async function fetchPublicPortfolioBundle(): Promise<PortfolioBundle> {
  if (!db) {
    return EMPTY_PORTFOLIO_BUNDLE;
  }

  try {
    const [
      settingsSnap,
      planetsSnap,
      projectsSnap,
      experienceSnap,
      skillsSnap,
      educationSnap,
      certsSnap,
      socialSnap,
    ] = await Promise.all([
      getDoc(doc(db, 'settings', 'general')),
      getDocs(query(collection(db, 'planets'), where('visible', '==', true))),
      getDocs(query(collection(db, 'projects'), where('published', '==', true))),
      getDocs(query(collection(db, 'experience'), orderBy('order', 'asc'))),
      getDocs(query(collection(db, 'skills'), orderBy('order', 'asc'))),
      getDocs(query(collection(db, 'education'), orderBy('order', 'asc'))),
      getDocs(query(collection(db, 'certifications'), orderBy('order', 'asc'))),
      getDocs(query(collection(db, 'socialLinks'), orderBy('order', 'asc'))),
    ]);

    const hasAnyFirestoreData =
      settingsSnap.exists() ||
      !planetsSnap.empty ||
      !projectsSnap.empty ||
      !experienceSnap.empty;

    if (!hasAnyFirestoreData) {
      return EMPTY_PORTFOLIO_BUNDLE;
    }

    const settings: GeneralSettings = settingsSnap.exists()
      ? {
          ...EMPTY_PORTFOLIO_BUNDLE.settings,
          ...(settingsSnap.data() as Partial<GeneralSettings>),
        }
      : { ...DEMO_SETTINGS, isDemo: false };

    const planets = mapSnapshot<Planet>(planetsSnap.docs).sort(
      (a, b) => (a.order ?? 0) - (b.order ?? 0)
    );
    const projects = mapSnapshot<Project>(projectsSnap.docs).sort(
      (a, b) => (a.order ?? 0) - (b.order ?? 0)
    );

    return {
      settings,
      planets,
      projects,
      experience: mapSnapshot<Experience>(experienceSnap.docs),
      skills: mapSnapshot<Skill>(skillsSnap.docs),
      education: mapSnapshot<Education>(educationSnap.docs),
      certifications: mapSnapshot<Certification>(certsSnap.docs),
      socialLinks: mapSnapshot<SocialLink>(socialSnap.docs),
      isDemoFallback: false,
    };
  } catch (error) {
    console.warn('Portfolio fetch fell back to empty bundle:', error);
    return EMPTY_PORTFOLIO_BUNDLE;
  }
}

/**
 * Fetches ALL records (including hidden planets and draft projects) for the Admin Dashboard.
 */
export async function fetchAdminPortfolioBundle(): Promise<PortfolioBundle> {
  const firestore = requireDb();

  const runTagged = async <T,>(path: string, fn: () => Promise<T>): Promise<T> => {
    try {
      return await fn();
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  };

  const [
    settingsSnap,
    planetsSnap,
    projectsSnap,
    experienceSnap,
    skillsSnap,
    educationSnap,
    certsSnap,
    socialSnap,
  ] = await Promise.all([
    runTagged('settings/general', () => getDoc(doc(firestore, 'settings', 'general'))),
    runTagged('planets', () => getDocs(query(collection(firestore, 'planets'), orderBy('order', 'asc')))),
    runTagged('projects', () => getDocs(query(collection(firestore, 'projects'), orderBy('order', 'asc')))),
    runTagged('experience', () => getDocs(query(collection(firestore, 'experience'), orderBy('order', 'asc')))),
    runTagged('skills', () => getDocs(query(collection(firestore, 'skills'), orderBy('order', 'asc')))),
    runTagged('education', () => getDocs(query(collection(firestore, 'education'), orderBy('order', 'asc')))),
    runTagged('certifications', () => getDocs(query(collection(firestore, 'certifications'), orderBy('order', 'asc')))),
    runTagged('socialLinks', () => getDocs(query(collection(firestore, 'socialLinks'), orderBy('order', 'asc')))),
  ]);

  return {
    settings: settingsSnap.exists()
      ? {
          ...EMPTY_PORTFOLIO_BUNDLE.settings,
          ...(settingsSnap.data() as Partial<GeneralSettings>),
        }
      : DEMO_SETTINGS,
    planets: mapSnapshot<Planet>(planetsSnap.docs),
    projects: mapSnapshot<Project>(projectsSnap.docs),
    experience: mapSnapshot<Experience>(experienceSnap.docs),
    skills: mapSnapshot<Skill>(skillsSnap.docs),
    education: mapSnapshot<Education>(educationSnap.docs),
    certifications: mapSnapshot<Certification>(certsSnap.docs),
    socialLinks: mapSnapshot<SocialLink>(socialSnap.docs),
    isDemoFallback: !settingsSnap.exists() && planetsSnap.empty,
  };
}

// Payload sanitizers strictly aligned with firebase-blueprint.json & firestore.rules

function buildSettingsPayload(input: GeneralSettings) {
  return {
    ownerName: clampString(input.ownerName, PORTFOLIO_LIMITS.ownerName) || 'Portfolio Owner',
    initials: clampString(input.initials, PORTFOLIO_LIMITS.initials) || 'PO',
    headline: clampString(input.headline, PORTFOLIO_LIMITS.headline) || 'Digital Architect',
    introText: clampString(input.introText, PORTFOLIO_LIMITS.introText),
    bio: clampString(input.bio, PORTFOLIO_LIMITS.bio),
    profileImageUrl: clampString(input.profileImageUrl, PORTFOLIO_LIMITS.url),
    location: clampString(input.location, PORTFOLIO_LIMITS.location),
    yearsExperience: Math.min(80, Math.max(0, Number(input.yearsExperience) || 0)),
    availability: clampString(input.availability, PORTFOLIO_LIMITS.availability),
    email: clampString(input.email, PORTFOLIO_LIMITS.email),
    resumeUrl: clampString(input.resumeUrl, PORTFOLIO_LIMITS.url),
    soundEnabledDefault: Boolean(input.soundEnabledDefault),
    interests: clampStringList(input.interests, PORTFOLIO_LIMITS.maxInterests, 120),
    isDemo: Boolean(input.isDemo),
  };
}

function buildPlanetPayload(input: Omit<Planet, 'id'>) {
  const safeColor = isValidHexColor(input.color) ? input.color.trim() : '#e8a468';
  const resolvedTitle = clampString(input.jobTitle, PORTFOLIO_LIMITS.jobTitle) || 'Specialist';
  const resolvedName =
    clampString(input.name, PORTFOLIO_LIMITS.planetName) ||
    clampString(resolvedTitle, PORTFOLIO_LIMITS.planetName) ||
    'Discipline';
  return {
    name: resolvedName,
    jobTitle: resolvedTitle,
    description: clampString(input.description, PORTFOLIO_LIMITS.planetDescription),
    color: safeColor,
    textureUrl: clampString(input.textureUrl, PORTFOLIO_LIMITS.url),
    orbitRadius: Math.min(100, Math.max(4, Number(input.orbitRadius) || 12)),
    orbitSpeed: Math.min(5, Math.max(0, Number(input.orbitSpeed) || 0.1)),
    orbitAngle: Math.min(6.28, Math.max(0, Number(input.orbitAngle) || 0)),
    size: Math.min(10, Math.max(0.3, Number(input.size) || 1.1)),
    hasRings: Boolean(input.hasRings),
    visible: Boolean(input.visible),
    order: Math.min(100, Math.max(0, Number(input.order) || 1)),
    highlights: clampStringList(input.highlights, PORTFOLIO_LIMITS.maxHighlights, 280),
  };
}

function buildProjectPayload(input: Omit<Project, 'id'>) {
  return {
    title: clampString(input.title, PORTFOLIO_LIMITS.projectTitle) || 'Untitled Project',
    shortDescription:
      clampString(input.shortDescription, PORTFOLIO_LIMITS.shortDescription) || 'Project summary',
    detailedDescription: clampString(input.detailedDescription, PORTFOLIO_LIMITS.detailedDescription),
    coverImageUrl: clampString(input.coverImageUrl, PORTFOLIO_LIMITS.url),
    galleryUrls: clampStringList(input.galleryUrls, PORTFOLIO_LIMITS.maxGallery, PORTFOLIO_LIMITS.url),
    videoUrl: clampString(input.videoUrl, PORTFOLIO_LIMITS.url),
    technologies: clampStringList(input.technologies, PORTFOLIO_LIMITS.maxTechnologies, 60),
    category: clampString(input.category, PORTFOLIO_LIMITS.category),
    liveUrl: clampString(input.liveUrl, PORTFOLIO_LIMITS.url),
    githubUrl: clampString(input.githubUrl, PORTFOLIO_LIMITS.url),
    planetId: clampString(input.planetId, 128) || 'planet-systems',
    featured: Boolean(input.featured),
    published: Boolean(input.published),
    order: Math.min(1000, Math.max(0, Number(input.order) || 1)),
  };
}

function buildExperiencePayload(input: Omit<Experience, 'id'>) {
  return {
    jobTitle: clampString(input.jobTitle, PORTFOLIO_LIMITS.jobTitle) || 'Role',
    company: clampString(input.company, PORTFOLIO_LIMITS.company) || 'Organization',
    employmentType: clampString(input.employmentType, PORTFOLIO_LIMITS.employmentType),
    location: clampString(input.location, PORTFOLIO_LIMITS.location),
    startDate: clampString(input.startDate, PORTFOLIO_LIMITS.date) || '2024',
    endDate: clampString(input.endDate, PORTFOLIO_LIMITS.date),
    current: Boolean(input.current),
    responsibilities: clampStringList(input.responsibilities, PORTFOLIO_LIMITS.maxBullets, 300),
    achievements: clampStringList(input.achievements, PORTFOLIO_LIMITS.maxBullets, 300),
    planetId: clampString(input.planetId, 128) || 'planet-systems',
    order: Math.min(1000, Math.max(0, Number(input.order) || 1)),
  };
}

function buildSkillPayload(input: Omit<Skill, 'id'>) {
  return {
    name: clampString(input.name, PORTFOLIO_LIMITS.skillName) || 'Skill',
    category: clampString(input.category, PORTFOLIO_LIMITS.category) || 'General',
    proficiency: Math.min(100, Math.max(0, Number(input.proficiency) || 80)),
    icon: clampString(input.icon, PORTFOLIO_LIMITS.icon),
    planetId: clampString(input.planetId, 128) || 'planet-systems',
    order: Math.min(1000, Math.max(0, Number(input.order) || 1)),
  };
}

function buildEducationPayload(input: Omit<Education, 'id'>) {
  return {
    institution: clampString(input.institution, PORTFOLIO_LIMITS.institution) || 'Institution',
    degree: clampString(input.degree, PORTFOLIO_LIMITS.degree) || 'Degree',
    fieldOfStudy: clampString(input.fieldOfStudy, PORTFOLIO_LIMITS.fieldOfStudy),
    startDate: clampString(input.startDate, PORTFOLIO_LIMITS.date) || '2020',
    graduationDate: clampString(input.graduationDate, PORTFOLIO_LIMITS.date),
    description: clampString(input.description, PORTFOLIO_LIMITS.eduDescription),
    order: Math.min(1000, Math.max(0, Number(input.order) || 1)),
  };
}

function buildCertificationPayload(input: Omit<Certification, 'id'>) {
  return {
    title: clampString(input.title, PORTFOLIO_LIMITS.certTitle) || 'Certification',
    issuingOrganization:
      clampString(input.issuingOrganization, PORTFOLIO_LIMITS.issuingOrg) || 'Organization',
    issueDate: clampString(input.issueDate, PORTFOLIO_LIMITS.date) || '2024',
    credentialUrl: clampString(input.credentialUrl, PORTFOLIO_LIMITS.url),
    imageUrl: clampString(input.imageUrl, PORTFOLIO_LIMITS.url),
    order: Math.min(1000, Math.max(0, Number(input.order) || 1)),
  };
}

function buildSocialLinkPayload(input: Omit<SocialLink, 'id'>) {
  return {
    platform: clampString(input.platform, PORTFOLIO_LIMITS.platform) || 'Website',
    label: clampString(input.label, PORTFOLIO_LIMITS.label) || 'Link',
    url: clampString(input.url, PORTFOLIO_LIMITS.url) || 'https://example.com',
    order: Math.min(1000, Math.max(0, Number(input.order) || 1)),
  };
}

export async function saveGeneralSettings(settings: GeneralSettings): Promise<void> {
  const firestore = requireDb();
  const path = 'settings/general';
  const ref = doc(firestore, 'settings', 'general');
  const payload = buildSettingsPayload(settings);

  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, {
        ...payload,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function savePlanet(planet: Omit<Planet, 'id'>, existingId?: string): Promise<string> {
  const firestore = requireDb();
  const id = existingId || generateSlugId('planet');
  const path = `planets/${id}`;
  const payload = buildPlanetPayload(planet);

  try {
    if (existingId) {
      await updateDoc(doc(firestore, 'planets', id), {
        ...payload,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(firestore, 'planets', id), {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function saveProject(project: Omit<Project, 'id'>, existingId?: string): Promise<string> {
  const firestore = requireDb();
  const id = existingId || generateSlugId('proj');
  const path = `projects/${id}`;
  const payload = buildProjectPayload(project);

  try {
    if (existingId) {
      await updateDoc(doc(firestore, 'projects', id), {
        ...payload,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(firestore, 'projects', id), {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function saveExperience(item: Omit<Experience, 'id'>, existingId?: string): Promise<string> {
  const firestore = requireDb();
  const id = existingId || generateSlugId('exp');
  const path = `experience/${id}`;
  const payload = buildExperiencePayload(item);

  try {
    if (existingId) {
      await updateDoc(doc(firestore, 'experience', id), {
        ...payload,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(firestore, 'experience', id), {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function saveSkill(item: Omit<Skill, 'id'>, existingId?: string): Promise<string> {
  const firestore = requireDb();
  const id = existingId || generateSlugId('skill');
  const path = `skills/${id}`;
  const payload = buildSkillPayload(item);

  try {
    if (existingId) {
      await updateDoc(doc(firestore, 'skills', id), {
        ...payload,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(firestore, 'skills', id), {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function saveEducation(item: Omit<Education, 'id'>, existingId?: string): Promise<string> {
  const firestore = requireDb();
  const id = existingId || generateSlugId('edu');
  const path = `education/${id}`;
  const payload = buildEducationPayload(item);

  try {
    if (existingId) {
      await updateDoc(doc(firestore, 'education', id), {
        ...payload,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(firestore, 'education', id), {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function saveCertification(
  item: Omit<Certification, 'id'>,
  existingId?: string
): Promise<string> {
  const firestore = requireDb();
  const id = existingId || generateSlugId('cert');
  const path = `certifications/${id}`;
  const payload = buildCertificationPayload(item);

  try {
    if (existingId) {
      await updateDoc(doc(firestore, 'certifications', id), {
        ...payload,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(firestore, 'certifications', id), {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function saveSocialLink(item: Omit<SocialLink, 'id'>, existingId?: string): Promise<string> {
  const firestore = requireDb();
  const id = existingId || generateSlugId('social');
  const path = `socialLinks/${id}`;
  const payload = buildSocialLinkPayload(item);

  try {
    if (existingId) {
      await updateDoc(doc(firestore, 'socialLinks', id), {
        ...payload,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(firestore, 'socialLinks', id), {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deletePortfolioDocument(
  collectionName: 'planets' | 'projects' | 'experience' | 'skills' | 'education' | 'certifications' | 'socialLinks',
  docId: string
): Promise<void> {
  const firestore = requireDb();
  const path = `${collectionName}/${docId}`;
  try {
    await deleteDoc(doc(firestore, collectionName, docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function seedDemoPortfolioToFirestore(): Promise<void> {
  const firestore = requireDb();
  const batch = writeBatch(firestore);

  batch.set(doc(firestore, 'settings', 'general'), {
    ...buildSettingsPayload(DEMO_SETTINGS),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  DEMO_PLANETS.forEach((planet) => {
    const { id, ...rest } = planet;
    batch.set(doc(firestore, 'planets', id), {
      ...buildPlanetPayload(rest),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  });

  DEMO_PROJECTS.forEach((project) => {
    const { id, ...rest } = project;
    batch.set(doc(firestore, 'projects', id), {
      ...buildProjectPayload(rest),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  });

  DEMO_EXPERIENCE.forEach((exp) => {
    const { id, ...rest } = exp;
    batch.set(doc(firestore, 'experience', id), {
      ...buildExperiencePayload(rest),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  });

  DEMO_SKILLS.forEach((skill) => {
    const { id, ...rest } = skill;
    batch.set(doc(firestore, 'skills', id), {
      ...buildSkillPayload(rest),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  });

  DEMO_EDUCATION.forEach((edu) => {
    const { id, ...rest } = edu;
    batch.set(doc(firestore, 'education', id), {
      ...buildEducationPayload(rest),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  });

  DEMO_CERTIFICATIONS.forEach((cert) => {
    const { id, ...rest } = cert;
    batch.set(doc(firestore, 'certifications', id), {
      ...buildCertificationPayload(rest),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  });

  DEMO_SOCIAL_LINKS.forEach((link) => {
    const { id, ...rest } = link;
    batch.set(doc(firestore, 'socialLinks', id), {
      ...buildSocialLinkPayload(rest),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'batch/seedDemo');
  }
}
