const { query, closePool } = require('../src/config/db');
const adminService = require('../src/modules/admin/admin.service');
const nomineesService = require('../src/modules/nominees/nominees.service');
const nomineesRepository = require('../src/modules/nominees/nominees.repository');

async function seed() {
  const adminRes = await query(
    `SELECT TOP 1 UserID, FullName
     FROM dbo.users
     WHERE EmployeeId = 'ADM001' AND Deleted = 0`
  );
  const adminUser = {
    userId: adminRes.recordset[0] ? adminRes.recordset[0].UserID : 1,
    sessionId: 0,
  };

  // 1. Seed ACTIVE nominees for EMP001, EMP002, EMP003 (idempotent)
  const activeNominees = [
    {
      employeeId: 'EMP001',
      mobileNo: '9876543210',
      payload: {
        nomineeName: 'Meena Rajesh Kumar',
        relationship: 'Spouse',
        mobileNumber: '9876543220',
        email: 'meena.kumar@example.com',
        dob: '1965-04-12',
        gender: 'Female',
        aadhaar: '451289341122',
        pan: 'ABCDE1234K',
        bank: {
          accountHolderName: 'Meena Rajesh Kumar',
          accountNumber: '309812340011',
          bankName: 'State Bank of India',
          branchName: 'Dadar East, Mumbai',
          ifscCode: 'SBIN0001802',
          accountType: 'Savings',
        },
        address: {
          state: 'Maharashtra',
          city: 'Mumbai',
          address: 'B-402, Shivaji Park CHS, Dadar West',
          pincode: '400028',
        },
      },
    },
    {
      employeeId: 'EMP002',
      mobileNo: '9876543215',
      payload: {
        nomineeName: 'Rohan Sunita Deshmukh',
        relationship: 'Son',
        mobileNumber: '9876543221',
        email: 'rohan.deshmukh@example.com',
        dob: '1991-09-23',
        gender: 'Male',
        aadhaar: '562390452233',
        pan: 'FGHIJ5678L',
        bank: {
          accountHolderName: 'Rohan Deshmukh',
          accountNumber: '501002348899',
          bankName: 'HDFC Bank',
          branchName: 'Thane West',
          ifscCode: 'HDFC0000145',
          accountType: 'Savings',
        },
        address: {
          state: 'Maharashtra',
          city: 'Thane',
          address: '12, Vartak Nagar, Pokhran Road',
          pincode: '400606',
        },
      },
    },
    {
      employeeId: 'EMP003',
      mobileNo: '9876543216',
      payload: {
        nomineeName: 'Vandana Anil Kulkarni',
        relationship: 'Spouse',
        mobileNumber: '9876543222',
        email: 'vandana.kulkarni@example.com',
        dob: '1966-11-05',
        gender: 'Female',
        aadhaar: '673401563344',
        pan: 'KLMNO9012M',
        bank: {
          accountHolderName: 'Vandana Anil Kulkarni',
          accountNumber: '002301567812',
          bankName: 'ICICI Bank',
          branchName: 'Kothrud, Pune',
          ifscCode: 'ICIC0000023',
          accountType: 'Savings',
        },
        address: {
          state: 'Maharashtra',
          city: 'Pune',
          address: 'Flat 8, Sahyadri Residency, Kothrud',
          pincode: '411038',
        },
      },
    },
  ];

  for (const item of activeNominees) {
    const emp = await nomineesRepository.getEmployeeSummaryByCode(item.employeeId);
    if (!emp) continue;
    const existing = await nomineesRepository.getLatestNomineeByEmployeeCode(item.employeeId);
    if (!existing) {
      await nomineesService.upsertMyNominee(
        {
          userId: emp.userId,
          employeeId: emp.employeeId,
          mobileNo: emp.mobileNumber || item.mobileNo,
        },
        item.payload
      );
      console.info(`[Seed] Added ACTIVE nominee for ${item.employeeId}: ${item.payload.nomineeName}`);
    } else {
      console.info(`[Seed] Nominee already exists for ${item.employeeId} (${existing.nominee_status})`);
    }
  }

  // 2. Seed EMP007 + Family Pension Transfer to Spouse Shalini (9876543226)
  let emp7 = await nomineesRepository.getEmployeeSummaryByCode('EMP007');
  if (!emp7) {
    await adminService.upsertEmployee(adminUser, {
      employeeId: 'EMP007',
      employeeName: 'Madhukar Bhosale',
      mobileNumber: '9876543225',
      email: 'madhukar.bhosale@mmrda.gov.in',
      aadhaar: '881234569001',
      pan: 'ABCPB7712Q',
      dob: '1954-03-18',
      retirementDate: '2014-03-31',
      department: 'Accounts & Finance',
      designation: 'Senior Accounts Officer',
      pensionType: 'Superannuation',
      gender: 'Male',
      status: 'Active',
    });
    emp7 = await nomineesRepository.getEmployeeSummaryByCode('EMP007');

    await nomineesService.upsertMyNominee(
      {
        userId: emp7.userId,
        employeeId: 'EMP007',
        mobileNo: '9876543225',
      },
      {
        nomineeName: 'Shalini Madhukar Bhosale',
        relationship: 'Spouse',
        mobileNumber: '9876543226',
        email: 'shalini.bhosale@example.com',
        dob: '1960-07-19',
        gender: 'Female',
        aadhaar: '784512674455',
        pan: 'XYZPB4419R',
        bank: {
          accountHolderName: 'Shalini Madhukar Bhosale',
          accountNumber: '601245789023',
          bankName: 'Bank of Maharashtra',
          branchName: 'Prabhadevi, Mumbai',
          ifscCode: 'MAHB0000164',
          accountType: 'Savings',
        },
        address: {
          state: 'Maharashtra',
          city: 'Mumbai',
          address: '301, Siddhivinayak Terrace, Prabhadevi',
          pincode: '400025',
        },
      }
    );

    await nomineesService.transferPensionToNominee(adminUser, 'EMP007', {
      deathDate: '2026-10-12',
      remarks: 'MCGM Death Certificate No. MH-MUM-2026-88412 verified.',
    });
    console.info('[Seed] Created EMP007 and transferred Family Pension to Shalini Madhukar Bhosale (9876543226)');
  } else {
    console.info(`[Seed] EMP007 already exists (${emp7.fullName}, ${emp7.pensionType})`);
  }
}

seed()
  .catch((err) => {
    console.error('[Seed Failed]', err);
    process.exitCode = 1;
  })
  .finally(() => closePool());
