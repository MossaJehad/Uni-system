import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { hashPassword } from "../src/lib/auth/password";
import { computeGpa, determineAcademicStanding, scoreToGrade } from "../src/lib/domain/grading";
import { computeInvoiceTotals, roundCents } from "../src/lib/domain/billing";

const connectionString =
  process.env.DATABASE_URL ??
  process.env.POSTGRES_PRISMA_URL ??
  process.env.POSTGRES_URL;

if (!connectionString) {
  throw new Error(
    "Missing DATABASE_URL (or POSTGRES_PRISMA_URL / POSTGRES_URL) environment variable."
  );
}

const adapter = new PrismaPg({ connectionString });
const prisma = new PrismaClient({ adapter });

async function main() {
  console.log("Seeding Alderbrook University database...");

  // Clear existing data in safe dependency order
  await prisma.payment.deleteMany();
  await prisma.invoiceItem.deleteMany();
  await prisma.invoice.deleteMany();
  await prisma.attendanceRecord.deleteMany();
  await prisma.classSession.deleteMany();
  await prisma.assessmentGrade.deleteMany();
  await prisma.assessment.deleteMany();
  await prisma.enrollment.deleteMany();
  await prisma.scheduleSlot.deleteMany();
  await prisma.courseSection.deleteMany();
  await prisma.coursePrerequisite.deleteMany();
  await prisma.course.deleteMany();
  await prisma.room.deleteMany();
  await prisma.semester.deleteMany();
  await prisma.studentProfile.deleteMany();
  await prisma.facultyProfile.deleteMany();
  await prisma.department.deleteMany();
  await prisma.user.deleteMany();

  const defaultHash = hashPassword("Password123!");

  // 1. Departments
  const deptCs = await prisma.department.create({
    data: {
      code: "CS",
      name: "Computer Science",
      building: "Turing Engineering Hall",
      officeRoom: "ENG-300",
      budget: 1450000,
      description: "Systems engineering, algorithms, artificial intelligence, and software architecture.",
    },
  });
  const deptMath = await prisma.department.create({
    data: {
      code: "MATH",
      name: "Mathematics",
      building: "Euler Science Center",
      officeRoom: "SCI-200",
      budget: 920000,
      description: "Pure and applied mathematics, probability theory, and statistical inference.",
    },
  });
  const deptEcon = await prisma.department.create({
    data: {
      code: "ECON",
      name: "Economics",
      building: "Whitman Hall",
      officeRoom: "HAL-210",
      budget: 880000,
      description: "Microeconomic theory, macroeconomics, econometrics, and public policy.",
    },
  });
  const deptBio = await prisma.department.create({
    data: {
      code: "BIO",
      name: "Biological Sciences",
      building: "Franklin Life Sciences",
      officeRoom: "BIO-100",
      budget: 1620000,
      description: "Molecular biology, genetics, cellular systems, and ecological research.",
    },
  });
  const deptHist = await prisma.department.create({
    data: {
      code: "HIST",
      name: "History",
      building: "Alderbrook Humanities",
      officeRoom: "HUM-110",
      budget: 640000,
      description: "Modern global history, institutional studies, and archival methodology.",
    },
  });

  // 2. Rooms
  const roomEng101 = await prisma.room.create({
    data: {
      code: "ENG-101",
      building: "Turing Engineering Hall",
      roomNumber: "101",
      capacity: 60,
      roomType: "LECTURE_HALL",
      hasProjector: true,
      isAccessible: true,
    },
  });
  const roomEng204 = await prisma.room.create({
    data: {
      code: "ENG-204",
      building: "Turing Engineering Hall",
      roomNumber: "204",
      capacity: 35,
      roomType: "CLASSROOM",
      hasProjector: true,
      isAccessible: true,
    },
  });
  const roomLab110 = await prisma.room.create({
    data: {
      code: "LAB-110",
      building: "Turing Engineering Hall",
      roomNumber: "110",
      capacity: 28,
      roomType: "LAB",
      hasProjector: true,
      isAccessible: true,
    },
  });
  const roomSci105 = await prisma.room.create({
    data: {
      code: "SCI-105",
      building: "Euler Science Center",
      roomNumber: "105",
      capacity: 50,
      roomType: "LECTURE_HALL",
      hasProjector: true,
      isAccessible: true,
    },
  });
  const roomSci210 = await prisma.room.create({
    data: {
      code: "SCI-210",
      building: "Euler Science Center",
      roomNumber: "210",
      capacity: 30,
      roomType: "SEMINAR",
      hasProjector: true,
      isAccessible: true,
    },
  });
  const roomHal201 = await prisma.room.create({
    data: {
      code: "HAL-201",
      building: "Whitman Hall",
      roomNumber: "201",
      capacity: 45,
      roomType: "LECTURE_HALL",
      hasProjector: true,
      isAccessible: true,
    },
  });
  const roomBio102 = await prisma.room.create({
    data: {
      code: "BIO-102",
      building: "Franklin Life Sciences",
      roomNumber: "102",
      capacity: 32,
      roomType: "LAB",
      hasProjector: true,
      isAccessible: true,
    },
  });
  const roomBio205 = await prisma.room.create({
    data: {
      code: "BIO-205",
      building: "Franklin Life Sciences",
      roomNumber: "205",
      capacity: 24,
      roomType: "LAB",
      hasProjector: true,
      isAccessible: true,
    },
  });
  const roomHum115 = await prisma.room.create({
    data: {
      code: "HUM-115",
      building: "Alderbrook Humanities",
      roomNumber: "115",
      capacity: 36,
      roomType: "SEMINAR",
      hasProjector: true,
      isAccessible: true,
    },
  });

  // 3. Semesters
  const semFall2025 = await prisma.semester.create({
    data: {
      code: "2025-FALL",
      name: "Fall 2025",
      startDate: new Date("2025-09-02T00:00:00Z"),
      endDate: new Date("2025-12-18T00:00:00Z"),
      addDropDeadline: new Date("2025-09-16T23:59:59Z"),
      tuitionPerCredit: 430,
      mandatoryFees: 300,
      status: "COMPLETED",
      isCurrent: false,
    },
  });
  const semSpring2026 = await prisma.semester.create({
    data: {
      code: "2026-SPRING",
      name: "Spring 2026",
      startDate: new Date("2026-01-19T00:00:00Z"),
      endDate: new Date("2026-05-12T00:00:00Z"),
      addDropDeadline: new Date("2026-02-02T23:59:59Z"),
      tuitionPerCredit: 440,
      mandatoryFees: 310,
      status: "COMPLETED",
      isCurrent: false,
    },
  });
  const semFall2026 = await prisma.semester.create({
    data: {
      code: "2026-FALL",
      name: "Fall 2026",
      startDate: new Date("2026-09-01T00:00:00Z"),
      endDate: new Date("2026-12-18T00:00:00Z"),
      addDropDeadline: new Date("2026-12-15T23:59:59Z"),
      tuitionPerCredit: 450,
      mandatoryFees: 320,
      status: "REGISTRATION_OPEN",
      isCurrent: true,
    },
  });

  // 4. Admin & Faculty Users
  const adminUser = await prisma.user.create({
    data: {
      email: "admin@alderbrook.edu",
      passwordHash: defaultHash,
      firstName: "Eleanor",
      lastName: "Vance",
      role: "ADMIN",
      phone: "+1 (617) 555-0100",
    },
  });

  const facChenUser = await prisma.user.create({
    data: {
      email: "d.chen@alderbrook.edu",
      passwordHash: defaultHash,
      firstName: "David",
      lastName: "Chen",
      role: "FACULTY",
      phone: "+1 (617) 555-0112",
      facultyProfile: {
        create: {
          employeeNumber: "FAC-1001",
          departmentId: deptCs.id,
          title: "Professor of Computer Science",
          officeLocation: "ENG-314",
          officeHours: "Tue/Thu 15:30–17:00",
          specialization: "Distributed Systems & Compilers",
          hireDate: new Date("2017-08-15T00:00:00Z"),
        },
      },
    },
    include: { facultyProfile: true },
  });

  const facPatelUser = await prisma.user.create({
    data: {
      email: "s.patel@alderbrook.edu",
      passwordHash: defaultHash,
      firstName: "Sunita",
      lastName: "Patel",
      role: "FACULTY",
      phone: "+1 (617) 555-0115",
      facultyProfile: {
        create: {
          employeeNumber: "FAC-1002",
          departmentId: deptMath.id,
          title: "Associate Professor of Mathematics",
          officeLocation: "SCI-224",
          officeHours: "Mon/Wed 13:30–15:00",
          specialization: "Linear Algebra & Stochastic Processes",
          hireDate: new Date("2019-08-20T00:00:00Z"),
        },
      },
    },
    include: { facultyProfile: true },
  });

  const facBrooksUser = await prisma.user.create({
    data: {
      email: "m.brooks@alderbrook.edu",
      passwordHash: defaultHash,
      firstName: "Marcus",
      lastName: "Brooks",
      role: "FACULTY",
      phone: "+1 (617) 555-0118",
      facultyProfile: {
        create: {
          employeeNumber: "FAC-1003",
          departmentId: deptEcon.id,
          title: "Professor of Economics",
          officeLocation: "HAL-218",
          officeHours: "Mon/Wed 15:00–16:30",
          specialization: "Macroeconomic Policy & Econometrics",
          hireDate: new Date("2015-09-01T00:00:00Z"),
        },
      },
    },
    include: { facultyProfile: true },
  });

  const facOkaforUser = await prisma.user.create({
    data: {
      email: "c.okafor@alderbrook.edu",
      passwordHash: defaultHash,
      firstName: "Clara",
      lastName: "Okafor",
      role: "FACULTY",
      phone: "+1 (617) 555-0121",
      facultyProfile: {
        create: {
          employeeNumber: "FAC-1004",
          departmentId: deptBio.id,
          title: "Associate Professor of Biology",
          officeLocation: "BIO-209",
          officeHours: "Tue/Thu 13:30–15:00",
          specialization: "Molecular Genetics & Genomics",
          hireDate: new Date("2020-01-10T00:00:00Z"),
        },
      },
    },
    include: { facultyProfile: true },
  });

  const facLindqvistUser = await prisma.user.create({
    data: {
      email: "h.lindqvist@alderbrook.edu",
      passwordHash: defaultHash,
      firstName: "Henrik",
      lastName: "Lindqvist",
      role: "FACULTY",
      phone: "+1 (617) 555-0124",
      facultyProfile: {
        create: {
          employeeNumber: "FAC-1005",
          departmentId: deptHist.id,
          title: "Assistant Professor of History",
          officeLocation: "HUM-118",
          officeHours: "Thu 13:00–15:00",
          specialization: "Modern European & Institutional History",
          hireDate: new Date("2022-08-22T00:00:00Z"),
        },
      },
    },
    include: { facultyProfile: true },
  });

  const facChen = facChenUser.facultyProfile!;
  const facPatel = facPatelUser.facultyProfile!;
  const facBrooks = facBrooksUser.facultyProfile!;
  const facOkafor = facOkaforUser.facultyProfile!;
  const facLindqvist = facLindqvistUser.facultyProfile!;

  // 5. Students
  const createStudent = async (data: {
    email: string;
    firstName: string;
    lastName: string;
    phone: string;
    studentNumber: string;
    departmentId: string;
    advisorId: string;
    program: string;
    admissionYear: number;
    expectedGradYear: number;
    maxCreditsPerTerm?: number;
  }) => {
    const u = await prisma.user.create({
      data: {
        email: data.email,
        passwordHash: defaultHash,
        firstName: data.firstName,
        lastName: data.lastName,
        role: "STUDENT",
        phone: data.phone,
        studentProfile: {
          create: {
            studentNumber: data.studentNumber,
            departmentId: data.departmentId,
            advisorId: data.advisorId,
            program: data.program,
            admissionYear: data.admissionYear,
            expectedGradYear: data.expectedGradYear,
            maxCreditsPerTerm: data.maxCreditsPerTerm ?? 18,
          },
        },
      },
      include: { studentProfile: true },
    });
    return u.studentProfile!;
  };

  const stuMaya = await createStudent({
    email: "maya.lin@alderbrook.edu",
    firstName: "Maya",
    lastName: "Lin",
    phone: "+1 (617) 555-0201",
    studentNumber: "STU-2024-0001",
    departmentId: deptCs.id,
    advisorId: facChen.id,
    program: "B.S. Computer Science",
    admissionYear: 2024,
    expectedGradYear: 2028,
  });
  const stuLiam = await createStudent({
    email: "liam.carter@alderbrook.edu",
    firstName: "Liam",
    lastName: "Carter",
    phone: "+1 (617) 555-0202",
    studentNumber: "STU-2025-0002",
    departmentId: deptCs.id,
    advisorId: facChen.id,
    program: "B.S. Computer Science",
    admissionYear: 2025,
    expectedGradYear: 2029,
  });
  const stuNadia = await createStudent({
    email: "nadia.hassan@alderbrook.edu",
    firstName: "Nadia",
    lastName: "Hassan",
    phone: "+1 (617) 555-0203",
    studentNumber: "STU-2023-0003",
    departmentId: deptEcon.id,
    advisorId: facBrooks.id,
    program: "B.A. Economics",
    admissionYear: 2023,
    expectedGradYear: 2027,
  });
  const stuOmar = await createStudent({
    email: "omar.farouk@alderbrook.edu",
    firstName: "Omar",
    lastName: "Farouk",
    phone: "+1 (617) 555-0204",
    studentNumber: "STU-2024-0004",
    departmentId: deptMath.id,
    advisorId: facPatel.id,
    program: "B.S. Applied Mathematics",
    admissionYear: 2024,
    expectedGradYear: 2028,
  });
  const stuSofia = await createStudent({
    email: "sofia.rossi@alderbrook.edu",
    firstName: "Sofia",
    lastName: "Rossi",
    phone: "+1 (617) 555-0205",
    studentNumber: "STU-2025-0005",
    departmentId: deptBio.id,
    advisorId: facOkafor.id,
    program: "B.S. Biological Sciences",
    admissionYear: 2025,
    expectedGradYear: 2029,
  });
  const stuEthan = await createStudent({
    email: "ethan.kim@alderbrook.edu",
    firstName: "Ethan",
    lastName: "Kim",
    phone: "+1 (617) 555-0206",
    studentNumber: "STU-2025-0006",
    departmentId: deptCs.id,
    advisorId: facChen.id,
    program: "B.S. Computer Science",
    admissionYear: 2025,
    expectedGradYear: 2029,
    maxCreditsPerTerm: 15,
  });
  const stuAmara = await createStudent({
    email: "amara.mensah@alderbrook.edu",
    firstName: "Amara",
    lastName: "Mensah",
    phone: "+1 (617) 555-0207",
    studentNumber: "STU-2024-0007",
    departmentId: deptHist.id,
    advisorId: facLindqvist.id,
    program: "B.A. History",
    admissionYear: 2024,
    expectedGradYear: 2028,
  });
  const stuLucas = await createStudent({
    email: "lucas.meyer@alderbrook.edu",
    firstName: "Lucas",
    lastName: "Meyer",
    phone: "+1 (617) 555-0208",
    studentNumber: "STU-2023-0008",
    departmentId: deptCs.id,
    advisorId: facChen.id,
    program: "B.S. Computer Science",
    admissionYear: 2023,
    expectedGradYear: 2027,
  });

  // 6. Courses & Prerequisites
  const cs101 = await prisma.course.create({
    data: {
      code: "CS-101",
      title: "Introduction to Computer Science",
      description: "Foundations of computation, problem decomposition, algorithms, and structured programming.",
      credits: 4,
      level: 100,
      departmentId: deptCs.id,
    },
  });
  const cs102 = await prisma.course.create({
    data: {
      code: "CS-102",
      title: "Data Structures & Abstraction",
      description: "Linear and hierarchical data structures, asymptotic analysis, hashing, and balanced trees.",
      credits: 4,
      level: 100,
      departmentId: deptCs.id,
    },
  });
  const cs201 = await prisma.course.create({
    data: {
      code: "CS-201",
      title: "Design & Analysis of Algorithms",
      description: "Divide-and-conquer, dynamic programming, graph algorithms, network flows, and NP-completeness.",
      credits: 4,
      level: 200,
      departmentId: deptCs.id,
    },
  });
  const cs301 = await prisma.course.create({
    data: {
      code: "CS-301",
      title: "Operating Systems & Concurrency",
      description: "Processes, scheduling, virtual memory, file systems, synchronization, and kernel design.",
      credits: 4,
      level: 300,
      departmentId: deptCs.id,
    },
  });
  const cs310 = await prisma.course.create({
    data: {
      code: "CS-310",
      title: "Database Management Systems",
      description: "Relational algebra, query optimization, indexing, B+ trees, ACID transactions, and recovery.",
      credits: 4,
      level: 300,
      departmentId: deptCs.id,
    },
  });
  const math101 = await prisma.course.create({
    data: {
      code: "MATH-101",
      title: "Calculus I",
      description: "Limits, continuity, differentiation, integration, and the Fundamental Theorem of Calculus.",
      credits: 4,
      level: 100,
      departmentId: deptMath.id,
    },
  });
  const math201 = await prisma.course.create({
    data: {
      code: "MATH-201",
      title: "Linear Algebra",
      description: "Vector spaces, linear transformations, eigenvalues, orthogonality, and matrix decompositions.",
      credits: 4,
      level: 200,
      departmentId: deptMath.id,
    },
  });
  const math301 = await prisma.course.create({
    data: {
      code: "MATH-301",
      title: "Probability & Mathematical Statistics",
      description: "Measure-theoretic foundations of probability, distributions, limit theorems, and estimation.",
      credits: 4,
      level: 300,
      departmentId: deptMath.id,
    },
  });
  const econ101 = await prisma.course.create({
    data: {
      code: "ECON-101",
      title: "Principles of Microeconomics",
      description: "Supply and demand, consumer choice, market structures, welfare economics, and externalities.",
      credits: 3,
      level: 100,
      departmentId: deptEcon.id,
    },
  });
  const econ201 = await prisma.course.create({
    data: {
      code: "ECON-201",
      title: "Intermediate Macroeconomics",
      description: "National income accounting, monetary and fiscal policy, inflation, and long-run growth.",
      credits: 3,
      level: 200,
      departmentId: deptEcon.id,
    },
  });
  const bio101 = await prisma.course.create({
    data: {
      code: "BIO-101",
      title: "Cellular & Molecular Biology",
      description: "Cell architecture, bioenergetics, DNA replication, transcription, and signal transduction.",
      credits: 4,
      level: 100,
      departmentId: deptBio.id,
    },
  });
  const bio201 = await prisma.course.create({
    data: {
      code: "BIO-201",
      title: "Principles of Genetics",
      description: "Mendelian inheritance, linkage mapping, gene regulation, and modern genomic techniques.",
      credits: 4,
      level: 200,
      departmentId: deptBio.id,
    },
  });
  const hist101 = await prisma.course.create({
    data: {
      code: "HIST-101",
      title: "Modern World History (1500–Present)",
      description: "Global trade networks, political revolutions, industrialization, and contemporary geopolitics.",
      credits: 3,
      level: 100,
      departmentId: deptHist.id,
    },
  });
  const hist210 = await prisma.course.create({
    data: {
      code: "HIST-210",
      title: "History of Scientific Institutions",
      description: "Evolution of universities, academies, and research laboratories from 1650 to the digital era.",
      credits: 3,
      level: 200,
      departmentId: deptHist.id,
    },
  });

  // Prerequisites
  await prisma.coursePrerequisite.createMany({
    data: [
      { courseId: cs102.id, prerequisiteId: cs101.id, minGrade: "C" },
      { courseId: cs201.id, prerequisiteId: cs102.id, minGrade: "C" },
      { courseId: cs301.id, prerequisiteId: cs201.id, minGrade: "C" },
      { courseId: cs310.id, prerequisiteId: cs201.id, minGrade: "C" },
      { courseId: math201.id, prerequisiteId: math101.id, minGrade: "C" },
      { courseId: math301.id, prerequisiteId: math201.id, minGrade: "C" },
      { courseId: econ201.id, prerequisiteId: econ101.id, minGrade: "C" },
      { courseId: bio201.id, prerequisiteId: bio101.id, minGrade: "C" },
    ],
  });

  // 7. Historical Sections & Completed Enrollments (Fall 2025 + Spring 2026)
  const f25Cs101 = await prisma.courseSection.create({
    data: { courseId: cs101.id, semesterId: semFall2025.id, sectionCode: "01", instructorId: facChen.id, capacity: 40 },
  });
  const f25Math101 = await prisma.courseSection.create({
    data: { courseId: math101.id, semesterId: semFall2025.id, sectionCode: "01", instructorId: facPatel.id, capacity: 45 },
  });
  const f25Econ101 = await prisma.courseSection.create({
    data: { courseId: econ101.id, semesterId: semFall2025.id, sectionCode: "01", instructorId: facBrooks.id, capacity: 40 },
  });
  const f25Bio101 = await prisma.courseSection.create({
    data: { courseId: bio101.id, semesterId: semFall2025.id, sectionCode: "01", instructorId: facOkafor.id, capacity: 32 },
  });
  const f25Hist101 = await prisma.courseSection.create({
    data: { courseId: hist101.id, semesterId: semFall2025.id, sectionCode: "01", instructorId: facLindqvist.id, capacity: 35 },
  });

  const s26Cs102 = await prisma.courseSection.create({
    data: { courseId: cs102.id, semesterId: semSpring2026.id, sectionCode: "01", instructorId: facChen.id, capacity: 35 },
  });
  const s26Cs201 = await prisma.courseSection.create({
    data: { courseId: cs201.id, semesterId: semSpring2026.id, sectionCode: "01", instructorId: facChen.id, capacity: 35 },
  });
  const s26Math201 = await prisma.courseSection.create({
    data: { courseId: math201.id, semesterId: semSpring2026.id, sectionCode: "01", instructorId: facPatel.id, capacity: 40 },
  });
  const s26Econ101 = await prisma.courseSection.create({
    data: { courseId: econ101.id, semesterId: semSpring2026.id, sectionCode: "01", instructorId: facBrooks.id, capacity: 40 },
  });
  const s26Hist101 = await prisma.courseSection.create({
    data: { courseId: hist101.id, semesterId: semSpring2026.id, sectionCode: "01", instructorId: facLindqvist.id, capacity: 35 },
  });

  const recordHistoricalGrade = async (
    studentId: string,
    sectionId: string,
    numericScore: number,
    gradedAt: Date
  ) => {
    const g = scoreToGrade(numericScore);
    await prisma.enrollment.create({
      data: {
        studentId,
        sectionId,
        status: "COMPLETED",
        numericScore,
        letterGrade: g.letter,
        gradePoints: g.points,
        gradedAt,
      },
    });
  };

  const dec25 = new Date("2025-12-20T12:00:00Z");
  const may26 = new Date("2026-05-15T12:00:00Z");

  // Maya Lin (Dean's List CS student)
  await recordHistoricalGrade(stuMaya.id, f25Cs101.id, 95, dec25);
  await recordHistoricalGrade(stuMaya.id, f25Math101.id, 91, dec25);
  await recordHistoricalGrade(stuMaya.id, f25Econ101.id, 94, dec25);
  await recordHistoricalGrade(stuMaya.id, s26Cs102.id, 96, may26);
  await recordHistoricalGrade(stuMaya.id, s26Cs201.id, 92, may26);
  await recordHistoricalGrade(stuMaya.id, s26Math201.id, 89, may26);

  // Liam Carter (Sophomore CS — has CS-101, MATH-101, missing CS-102/CS-201)
  await recordHistoricalGrade(stuLiam.id, f25Cs101.id, 84, dec25);
  await recordHistoricalGrade(stuLiam.id, f25Math101.id, 78, dec25);
  await recordHistoricalGrade(stuLiam.id, s26Econ101.id, 88, may26);

  // Nadia Hassan (Senior ECON)
  await recordHistoricalGrade(stuNadia.id, f25Econ101.id, 94, dec25);
  await recordHistoricalGrade(stuNadia.id, f25Math101.id, 86, dec25);
  await recordHistoricalGrade(stuNadia.id, s26Hist101.id, 91, may26);

  // Omar Farouk (Junior MATH)
  await recordHistoricalGrade(stuOmar.id, f25Math101.id, 96, dec25);
  await recordHistoricalGrade(stuOmar.id, f25Cs101.id, 88, dec25);
  await recordHistoricalGrade(stuOmar.id, s26Math201.id, 93, may26);
  await recordHistoricalGrade(stuOmar.id, s26Cs102.id, 85, may26);

  // Sofia Rossi (Sophomore BIO)
  await recordHistoricalGrade(stuSofia.id, f25Bio101.id, 90, dec25);
  await recordHistoricalGrade(stuSofia.id, f25Math101.id, 82, dec25);

  // Ethan Kim (Academic Probation — low grades in Spring 2026)
  await recordHistoricalGrade(stuEthan.id, f25Math101.id, 68, dec25);
  await recordHistoricalGrade(stuEthan.id, f25Hist101.id, 71, dec25);
  await recordHistoricalGrade(stuEthan.id, s26Econ101.id, 55, may26);

  // Amara Mensah (Junior HIST)
  await recordHistoricalGrade(stuAmara.id, f25Hist101.id, 94, dec25);
  await recordHistoricalGrade(stuAmara.id, f25Econ101.id, 87, dec25);

  // Lucas Meyer (Senior CS)
  await recordHistoricalGrade(stuLucas.id, f25Cs101.id, 90, dec25);
  await recordHistoricalGrade(stuLucas.id, f25Math101.id, 85, dec25);
  await recordHistoricalGrade(stuLucas.id, s26Cs102.id, 88, may26);
  await recordHistoricalGrade(stuLucas.id, s26Cs201.id, 86, may26);
  await recordHistoricalGrade(stuLucas.id, s26Math201.id, 81, may26);

  // 8. Fall 2026 Active Sections & Conflict-Free Schedules
  const createSectionWithSchedule = async (params: {
    courseId: string;
    sectionCode: string;
    instructorId: string;
    capacity: number;
    syllabusSummary: string;
    slots: Array<{
      roomId: string;
      dayOfWeek: "MON" | "TUE" | "WED" | "THU" | "FRI" | "SAT";
      startMinutes: number;
      endMinutes: number;
    }>;
  }) => {
    return prisma.courseSection.create({
      data: {
        courseId: params.courseId,
        semesterId: semFall2026.id,
        sectionCode: params.sectionCode,
        instructorId: params.instructorId,
        capacity: params.capacity,
        syllabusSummary: params.syllabusSummary,
        schedules: { create: params.slots },
      },
    });
  };

  const f26Cs101 = await createSectionWithSchedule({
    courseId: cs101.id,
    sectionCode: "01",
    instructorId: facChen.id,
    capacity: 40,
    syllabusSummary: "Weekly programming labs, algorithmic thinking workshops, midterm and final exam.",
    slots: [
      { roomId: roomEng101.id, dayOfWeek: "MON", startMinutes: 540, endMinutes: 630 },
      { roomId: roomEng101.id, dayOfWeek: "WED", startMinutes: 540, endMinutes: 630 },
    ],
  });
  const f26Cs102 = await createSectionWithSchedule({
    courseId: cs102.id,
    sectionCode: "01",
    instructorId: facChen.id,
    capacity: 30,
    syllabusSummary: "Implementation of trees, graphs, hash tables, and memory-efficient structures.",
    slots: [
      { roomId: roomEng204.id, dayOfWeek: "TUE", startMinutes: 540, endMinutes: 630 },
      { roomId: roomEng204.id, dayOfWeek: "THU", startMinutes: 540, endMinutes: 630 },
    ],
  });
  const f26Cs201 = await createSectionWithSchedule({
    courseId: cs201.id,
    sectionCode: "01",
    instructorId: facChen.id,
    capacity: 30,
    syllabusSummary: "Formal proofs of correctness, runtime analysis, dynamic programming, and NP-hardness.",
    slots: [
      { roomId: roomEng204.id, dayOfWeek: "MON", startMinutes: 660, endMinutes: 750 },
      { roomId: roomEng204.id, dayOfWeek: "WED", startMinutes: 660, endMinutes: 750 },
    ],
  });
  const f26Cs301 = await createSectionWithSchedule({
    courseId: cs301.id,
    sectionCode: "01",
    instructorId: facChen.id,
    capacity: 25,
    syllabusSummary: "Kernel labs in C/Rust: user-space threading, virtual memory paging, and ext-style FS.",
    slots: [
      { roomId: roomLab110.id, dayOfWeek: "TUE", startMinutes: 810, endMinutes: 900 },
      { roomId: roomLab110.id, dayOfWeek: "THU", startMinutes: 810, endMinutes: 900 },
    ],
  });
  const f26Cs310 = await createSectionWithSchedule({
    courseId: cs310.id,
    sectionCode: "01",
    instructorId: facChen.id,
    capacity: 25,
    syllabusSummary: "Storage engines, B+ tree indexing, cost-based optimizers, and MVCC concurrency control.",
    slots: [
      { roomId: roomLab110.id, dayOfWeek: "MON", startMinutes: 840, endMinutes: 930 },
      { roomId: roomLab110.id, dayOfWeek: "WED", startMinutes: 840, endMinutes: 930 },
    ],
  });
  const f26Math101 = await createSectionWithSchedule({
    courseId: math101.id,
    sectionCode: "01",
    instructorId: facPatel.id,
    capacity: 45,
    syllabusSummary: "Problem sets, recitations, two midterms, and comprehensive final.",
    slots: [
      { roomId: roomSci105.id, dayOfWeek: "MON", startMinutes: 540, endMinutes: 630 },
      { roomId: roomSci105.id, dayOfWeek: "WED", startMinutes: 540, endMinutes: 630 },
    ],
  });
  const f26Math201 = await createSectionWithSchedule({
    courseId: math201.id,
    sectionCode: "01",
    instructorId: facPatel.id,
    capacity: 40,
    syllabusSummary: "Proof-based linear algebra with computational labs in spectral decomposition.",
    slots: [
      { roomId: roomSci105.id, dayOfWeek: "TUE", startMinutes: 660, endMinutes: 750 },
      { roomId: roomSci105.id, dayOfWeek: "THU", startMinutes: 660, endMinutes: 750 },
    ],
  });
  const f26Math301 = await createSectionWithSchedule({
    courseId: math301.id,
    sectionCode: "01",
    instructorId: facPatel.id,
    capacity: 28,
    syllabusSummary: "Rigorous probability theory, Bayesian and frequentist inference, and simulation project.",
    slots: [
      { roomId: roomSci210.id, dayOfWeek: "MON", startMinutes: 660, endMinutes: 750 },
      { roomId: roomSci210.id, dayOfWeek: "WED", startMinutes: 660, endMinutes: 750 },
    ],
  });
  const f26Econ101 = await createSectionWithSchedule({
    courseId: econ101.id,
    sectionCode: "01",
    instructorId: facBrooks.id,
    capacity: 40,
    syllabusSummary: "Case studies in pricing, market failure, taxation, and regulatory economics.",
    slots: [
      { roomId: roomHal201.id, dayOfWeek: "TUE", startMinutes: 540, endMinutes: 630 },
      { roomId: roomHal201.id, dayOfWeek: "THU", startMinutes: 540, endMinutes: 630 },
    ],
  });
  const f26Econ201 = await createSectionWithSchedule({
    courseId: econ201.id,
    sectionCode: "01",
    instructorId: facBrooks.id,
    capacity: 35,
    syllabusSummary: "IS-LM/AS-AD modeling, central banking, inflation dynamics, and empirical data brief.",
    slots: [
      { roomId: roomHal201.id, dayOfWeek: "MON", startMinutes: 780, endMinutes: 870 },
      { roomId: roomHal201.id, dayOfWeek: "WED", startMinutes: 780, endMinutes: 870 },
    ],
  });
  const f26Bio101 = await createSectionWithSchedule({
    courseId: bio101.id,
    sectionCode: "01",
    instructorId: facOkafor.id,
    capacity: 30,
    syllabusSummary: "Lectures paired with weekly wet-lab microscopy and molecular assay sessions.",
    slots: [
      { roomId: roomBio102.id, dayOfWeek: "TUE", startMinutes: 660, endMinutes: 750 },
      { roomId: roomBio102.id, dayOfWeek: "THU", startMinutes: 660, endMinutes: 750 },
      { roomId: roomBio102.id, dayOfWeek: "FRI", startMinutes: 600, endMinutes: 690 },
    ],
  });
  const f26Bio201 = await createSectionWithSchedule({
    courseId: bio201.id,
    sectionCode: "01",
    instructorId: facOkafor.id,
    capacity: 22,
    syllabusSummary: "Genetic crosses, CRISPR literature review, and bioinformatics lab module.",
    slots: [
      { roomId: roomBio205.id, dayOfWeek: "MON", startMinutes: 600, endMinutes: 690 },
      { roomId: roomBio205.id, dayOfWeek: "WED", startMinutes: 600, endMinutes: 690 },
    ],
  });
  const f26Hist101 = await createSectionWithSchedule({
    courseId: hist101.id,
    sectionCode: "01",
    instructorId: facLindqvist.id,
    capacity: 35,
    syllabusSummary: "Primary-source seminar discussions, historiography essays, and archival research paper.",
    slots: [
      { roomId: roomHum115.id, dayOfWeek: "TUE", startMinutes: 930, endMinutes: 1020 },
      { roomId: roomHum115.id, dayOfWeek: "THU", startMinutes: 930, endMinutes: 1020 },
    ],
  });
  const f26Hist210 = await createSectionWithSchedule({
    courseId: hist210.id,
    sectionCode: "01",
    instructorId: facLindqvist.id,
    capacity: 25,
    syllabusSummary: "Weekly colloquium on scientific societies, university charters, and research funding.",
    slots: [
      { roomId: roomHum115.id, dayOfWeek: "FRI", startMinutes: 780, endMinutes: 930 },
    ],
  });

  // 9. Fall 2026 Active Enrollments (strictly conflict-free!)
  const enrMayaCs301 = await prisma.enrollment.create({ data: { studentId: stuMaya.id, sectionId: f26Cs301.id } });
  const enrMayaCs310 = await prisma.enrollment.create({ data: { studentId: stuMaya.id, sectionId: f26Cs310.id } });
  const enrMayaMath301 = await prisma.enrollment.create({ data: { studentId: stuMaya.id, sectionId: f26Math301.id } });
  const enrMayaHist101 = await prisma.enrollment.create({ data: { studentId: stuMaya.id, sectionId: f26Hist101.id } });

  const enrLiamCs102 = await prisma.enrollment.create({ data: { studentId: stuLiam.id, sectionId: f26Cs102.id } });
  const enrLiamMath201 = await prisma.enrollment.create({ data: { studentId: stuLiam.id, sectionId: f26Math201.id } });
  await prisma.enrollment.create({ data: { studentId: stuLiam.id, sectionId: f26Hist101.id } });
  await prisma.enrollment.create({ data: { studentId: stuLiam.id, sectionId: f26Hist210.id } });

  await prisma.enrollment.create({ data: { studentId: stuNadia.id, sectionId: f26Econ201.id } });
  await prisma.enrollment.create({ data: { studentId: stuNadia.id, sectionId: f26Math201.id } });
  await prisma.enrollment.create({ data: { studentId: stuNadia.id, sectionId: f26Hist210.id } });
  await prisma.enrollment.create({ data: { studentId: stuNadia.id, sectionId: f26Cs101.id } });

  await prisma.enrollment.create({ data: { studentId: stuOmar.id, sectionId: f26Math301.id } });
  await prisma.enrollment.create({ data: { studentId: stuOmar.id, sectionId: f26Econ101.id } });
  await prisma.enrollment.create({ data: { studentId: stuOmar.id, sectionId: f26Hist101.id } });

  await prisma.enrollment.create({ data: { studentId: stuSofia.id, sectionId: f26Bio201.id } });
  await prisma.enrollment.create({ data: { studentId: stuSofia.id, sectionId: f26Econ101.id } });
  await prisma.enrollment.create({ data: { studentId: stuSofia.id, sectionId: f26Hist101.id } });

  await prisma.enrollment.create({ data: { studentId: stuEthan.id, sectionId: f26Cs101.id } });
  await prisma.enrollment.create({ data: { studentId: stuEthan.id, sectionId: f26Econ101.id } });
  await prisma.enrollment.create({ data: { studentId: stuEthan.id, sectionId: f26Hist101.id } });

  await prisma.enrollment.create({ data: { studentId: stuAmara.id, sectionId: f26Hist210.id } });
  await prisma.enrollment.create({ data: { studentId: stuAmara.id, sectionId: f26Econ201.id } });
  await prisma.enrollment.create({ data: { studentId: stuAmara.id, sectionId: f26Bio101.id } });

  const enrLucasCs301 = await prisma.enrollment.create({ data: { studentId: stuLucas.id, sectionId: f26Cs301.id } });
  const enrLucasCs310 = await prisma.enrollment.create({ data: { studentId: stuLucas.id, sectionId: f26Cs310.id } });
  await prisma.enrollment.create({ data: { studentId: stuLucas.id, sectionId: f26Econ101.id } });

  // Unused references to silence lint while verifying all active sections exist
  void f26Cs201;
  void f26Math101;
  void enrMayaHist101;
  void enrLiamCs102;
  void enrLiamMath201;

  // 10. Assessments & In-Progress Grades for Fall 2026 sections
  const cs301Lab1 = await prisma.assessment.create({
    data: {
      sectionId: f26Cs301.id,
      title: "Lab 1: Process Scheduler",
      category: "LAB",
      weight: 20,
      maxScore: 100,
      dueDate: new Date("2026-09-25T23:59:00Z"),
    },
  });
  const cs301Midterm = await prisma.assessment.create({
    data: {
      sectionId: f26Cs301.id,
      title: "Midterm Examination",
      category: "EXAM",
      weight: 30,
      maxScore: 100,
      dueDate: new Date("2026-10-20T15:00:00Z"),
    },
  });
  await prisma.assessment.create({
    data: {
      sectionId: f26Cs301.id,
      title: "Kernel Virtual Memory Project",
      category: "PROJECT",
      weight: 25,
      maxScore: 100,
      dueDate: new Date("2026-11-18T23:59:00Z"),
    },
  });
  await prisma.assessment.create({
    data: {
      sectionId: f26Cs301.id,
      title: "Final Examination",
      category: "EXAM",
      weight: 25,
      maxScore: 100,
      dueDate: new Date("2026-12-14T15:00:00Z"),
    },
  });

  await prisma.assessmentGrade.createMany({
    data: [
      { enrollmentId: enrMayaCs301.id, assessmentId: cs301Lab1.id, score: 97, feedback: "Clean priority queue implementation and thorough stress tests." },
      { enrollmentId: enrMayaCs301.id, assessmentId: cs301Midterm.id, score: 94, feedback: "Strong mastery of concurrency and deadlock avoidance." },
      { enrollmentId: enrLucasCs301.id, assessmentId: cs301Lab1.id, score: 88, feedback: "Good scheduler design; minor edge case in round-robin quantum." },
      { enrollmentId: enrLucasCs301.id, assessmentId: cs301Midterm.id, score: 85, feedback: "Solid paging calculations." },
    ],
  });

  const cs310Hw1 = await prisma.assessment.create({
    data: {
      sectionId: f26Cs310.id,
      title: "B+ Tree Storage Engine",
      category: "PROJECT",
      weight: 35,
      maxScore: 100,
      dueDate: new Date("2026-10-12T23:59:00Z"),
    },
  });
  const cs310Midterm = await prisma.assessment.create({
    data: {
      sectionId: f26Cs310.id,
      title: "Relational Algebra & Query Planning Midterm",
      category: "EXAM",
      weight: 30,
      maxScore: 100,
      dueDate: new Date("2026-10-28T15:30:00Z"),
    },
  });
  await prisma.assessment.create({
    data: {
      sectionId: f26Cs310.id,
      title: "Final Exam & Transaction Recovery",
      category: "EXAM",
      weight: 35,
      maxScore: 100,
      dueDate: new Date("2026-12-16T15:30:00Z"),
    },
  });
  await prisma.assessmentGrade.createMany({
    data: [
      { enrollmentId: enrMayaCs310.id, assessmentId: cs310Hw1.id, score: 95, feedback: "Zero page leaks; fast split/merge rebalancing." },
      { enrollmentId: enrMayaCs310.id, assessmentId: cs310Midterm.id, score: 91, feedback: "Accurate join-order selectivity estimates." },
      { enrollmentId: enrLucasCs310.id, assessmentId: cs310Hw1.id, score: 89, feedback: "Well-structured buffer pool manager." },
      { enrollmentId: enrLucasCs310.id, assessmentId: cs310Midterm.id, score: 82, feedback: "Review two-phase locking edge cases." },
    ],
  });

  const math301Ps1 = await prisma.assessment.create({
    data: {
      sectionId: f26Math301.id,
      title: "Problem Set 1–3 (Probability Axioms)",
      category: "ASSIGNMENT",
      weight: 30,
      maxScore: 100,
      dueDate: new Date("2026-10-05T23:59:00Z"),
    },
  });
  await prisma.assessment.create({
    data: {
      sectionId: f26Math301.id,
      title: "Midterm Exam",
      category: "EXAM",
      weight: 35,
      maxScore: 100,
      dueDate: new Date("2026-10-26T12:30:00Z"),
    },
  });
  await prisma.assessment.create({
    data: {
      sectionId: f26Math301.id,
      title: "Final Exam",
      category: "EXAM",
      weight: 35,
      maxScore: 100,
      dueDate: new Date("2026-12-15T12:30:00Z"),
    },
  });
  await prisma.assessmentGrade.create({
    data: {
      enrollmentId: enrMayaMath301.id,
      assessmentId: math301Ps1.id,
      score: 93,
      feedback: "Clear measure-theoretic proofs.",
    },
  });

  // 11. Class Sessions & Attendance Records
  const cs301Sessions = [
    { date: "2026-09-03T13:30:00Z", topic: "OS Architecture & System Calls" },
    { date: "2026-09-08T13:30:00Z", topic: "Process Control Blocks & Context Switching" },
    { date: "2026-09-10T13:30:00Z", topic: "CPU Scheduling Policies (MLFQ & CFS)" },
    { date: "2026-09-15T13:30:00Z", topic: "Locks, Semaphores, and Condition Variables" },
  ];

  for (let idx = 0; idx < cs301Sessions.length; idx++) {
    const sess = await prisma.classSession.create({
      data: {
        sectionId: f26Cs301.id,
        sessionDate: new Date(cs301Sessions[idx].date),
        topic: cs301Sessions[idx].topic,
      },
    });
    await prisma.attendanceRecord.createMany({
      data: [
        {
          sessionId: sess.id,
          studentId: stuMaya.id,
          status: idx === 2 ? "LATE" : "PRESENT",
          remarks: idx === 2 ? "Arrived 5 minutes late from Science Center" : null,
          markedById: facChenUser.id,
        },
        {
          sessionId: sess.id,
          studentId: stuLucas.id,
          status: idx === 3 ? "ABSENT" : "PRESENT",
          markedById: facChenUser.id,
        },
      ],
    });
  }

  const cs310Sessions = [
    { date: "2026-09-02T14:00:00Z", topic: "Relational Model & Storage Hierarchy" },
    { date: "2026-09-07T14:00:00Z", topic: "Buffer Pools & Page Replacement" },
    { date: "2026-09-09T14:00:00Z", topic: "B+ Tree Indexing & Bulk Loading" },
  ];
  for (let idx = 0; idx < cs310Sessions.length; idx++) {
    const sess = await prisma.classSession.create({
      data: {
        sectionId: f26Cs310.id,
        sessionDate: new Date(cs310Sessions[idx].date),
        topic: cs310Sessions[idx].topic,
      },
    });
    await prisma.attendanceRecord.createMany({
      data: [
        { sessionId: sess.id, studentId: stuMaya.id, status: "PRESENT", markedById: facChenUser.id },
        { sessionId: sess.id, studentId: stuLucas.id, status: idx === 1 ? "EXCUSED" : "PRESENT", remarks: idx === 1 ? "Career fair interview" : null, markedById: facChenUser.id },
      ],
    });
  }

  // 12. Compute Academic Standing for every student from historical completed grades
  const allStudents = await prisma.studentProfile.findMany({
    include: {
      enrollments: {
        include: {
          section: {
            include: {
              course: true,
              semester: true,
            },
          },
        },
      },
    },
  });

  for (const st of allStudents) {
    const gpaSummary = computeGpa(
      st.enrollments.map((e) => ({
        courseId: e.section.courseId,
        semesterId: e.section.semesterId,
        semesterStartDate: e.section.semester.startDate,
        credits: e.section.course.credits,
        status: e.status,
        letterGrade: e.letterGrade,
        gradePoints: e.gradePoints,
      })),
      { deduplicateRetakes: true }
    );
    const standing = determineAcademicStanding(
      gpaSummary.gpa,
      gpaSummary.attemptedCredits
    );
    await prisma.studentProfile.update({
      where: { id: st.id },
      data: { standing },
    });
  }

  // 13. Generate Fall 2026 Invoices + Scholarships + Payments
  let receiptSeq = 1;
  const studentBillingConfig: Record<
    string,
    { scholarship?: { label: string; amount: number }; payment?: { amount: number; method: "BANK_TRANSFER" | "CREDIT_CARD" | "CHECK" }; dueDate: Date }
  > = {
    [stuMaya.id]: {
      scholarship: { label: "Presidential Merit Scholarship (Fall 2026)", amount: -2500 },
      payment: { amount: 3000, method: "BANK_TRANSFER" },
      dueDate: new Date("2026-12-15T00:00:00Z"),
    },
    [stuLiam.id]: {
      payment: { amount: 2000, method: "CREDIT_CARD" },
      dueDate: new Date("2026-12-15T00:00:00Z"),
    },
    [stuNadia.id]: {
      scholarship: { label: "Economics Honors Fellowship", amount: -1800 },
      payment: { amount: 4820, method: "BANK_TRANSFER" },
      dueDate: new Date("2026-12-15T00:00:00Z"),
    },
    [stuOmar.id]: {
      scholarship: { label: "STEM Academic Excellence Grant", amount: -1500 },
      dueDate: new Date("2026-12-15T00:00:00Z"),
    },
    [stuSofia.id]: {
      payment: { amount: 4820, method: "CHECK" },
      dueDate: new Date("2026-12-15T00:00:00Z"),
    },
    [stuEthan.id]: {
      // Intentionally past due date so OVERDUE status is visible for Admin billing
      dueDate: new Date("2026-10-01T00:00:00Z"),
    },
    [stuAmara.id]: {
      payment: { amount: 1500, method: "CREDIT_CARD" },
      dueDate: new Date("2026-12-15T00:00:00Z"),
    },
    [stuLucas.id]: {
      scholarship: { label: "Senior Capstone Computing Grant", amount: -1200 },
      payment: { amount: 4070, method: "BANK_TRANSFER" },
      dueDate: new Date("2026-12-15T00:00:00Z"),
    },
  };

  for (const st of allStudents) {
    const f26Enr = st.enrollments.filter(
      (e) => e.section.semesterId === semFall2026.id && e.status === "ENROLLED"
    );
    const totalCredits = f26Enr.reduce((s, e) => s + e.section.course.credits, 0);
    if (totalCredits === 0) continue;

    const cfg = studentBillingConfig[st.id] ?? { dueDate: new Date("2026-12-15T00:00:00Z") };
    const tuitionAmount = roundCents(totalCredits * semFall2026.tuitionPerCredit);

    const items: Array<{
      type: "TUITION" | "FEE" | "SCHOLARSHIP";
      description: string;
      quantity: number;
      unitPrice: number;
      amount: number;
    }> = [
      {
        type: "TUITION",
        description: `Undergraduate Tuition (${semFall2026.name} — ${totalCredits} credits)`,
        quantity: totalCredits,
        unitPrice: semFall2026.tuitionPerCredit,
        amount: tuitionAmount,
      },
      {
        type: "FEE",
        description: "University Registration & Student Services Fee",
        quantity: 1,
        unitPrice: semFall2026.mandatoryFees,
        amount: semFall2026.mandatoryFees,
      },
    ];

    if (cfg.scholarship) {
      items.push({
        type: "SCHOLARSHIP",
        description: cfg.scholarship.label,
        quantity: 1,
        unitPrice: cfg.scholarship.amount,
        amount: cfg.scholarship.amount,
      });
    }

    const rawTotalsBeforePay = computeInvoiceTotals({
      items,
      payments: [],
      dueDate: cfg.dueDate,
    });

    const paymentsToCreate: Array<{
      receiptNumber: string;
      amount: number;
      method: "BANK_TRANSFER" | "CREDIT_CARD" | "CHECK";
      reference: string;
      recordedById: string;
    }> = [];

    if (cfg.payment) {
      const cappedAmount = Math.min(cfg.payment.amount, rawTotalsBeforePay.totalAmount);
      if (cappedAmount > 0) {
        paymentsToCreate.push({
          receiptNumber: `RCP-2026-${String(receiptSeq++).padStart(4, "0")}`,
          amount: roundCents(cappedAmount),
          method: cfg.payment.method,
          reference: `TXN-${st.studentNumber.slice(-4)}-F26`,
          recordedById: adminUser.id,
        });
      }
    }

    const finalTotals = computeInvoiceTotals({
      items,
      payments: paymentsToCreate,
      dueDate: cfg.dueDate,
    });

    await prisma.invoice.create({
      data: {
        invoiceNumber: `INV-2026FALL-${st.studentNumber.slice(-4)}`,
        studentId: st.id,
        semesterId: semFall2026.id,
        dueDate: cfg.dueDate,
        subtotal: finalTotals.subtotal,
        discountTotal: finalTotals.discountTotal,
        totalAmount: finalTotals.totalAmount,
        amountPaid: finalTotals.amountPaid,
        balanceDue: finalTotals.balanceDue,
        status: finalTotals.status,
        items: { create: items },
        payments: { create: paymentsToCreate },
      },
    });
  }

  console.log("Seed complete!");
  console.log("Demo Accounts (all use Password123!):");
  console.log("  ADMIN:   admin@alderbrook.edu");
  console.log("  FACULTY: d.chen@alderbrook.edu");
  console.log("  STUDENT: maya.lin@alderbrook.edu (Dean's List Junior CS)");
  console.log("  STUDENT: liam.carter@alderbrook.edu (Sophomore CS, prereq tests)");
}

main()
  .catch((err) => {
    console.error("Seed error:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
