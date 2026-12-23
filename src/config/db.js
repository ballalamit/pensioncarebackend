const sql = require('mssql');
const env = require('./env');

const dbConfig = {
  server: env.db.server,
  port: env.db.port,
  database: env.db.database,
  user: env.db.user,
  password: env.db.password,
  requestTimeout: env.db.requestTimeout,
  pool: {
    max: env.db.poolMax,
    min: env.db.poolMin,
    idleTimeoutMillis: 30000,
  },
  options: {
    encrypt: env.db.encrypt,
    trustServerCertificate: env.db.trustServerCertificate,
  },
};

let poolPromise = null;
let overridePool = null;

function setPoolForTests(mockPool) {
  overridePool = mockPool;
}

async function getPool() {
  if (overridePool) return overridePool;
  if (!poolPromise) {
    poolPromise = new sql.ConnectionPool(dbConfig)
      .connect()
      .then((pool) => {
        pool.on('error', (err) => {
          console.error('[DB Pool Error]', err.message);
          poolPromise = null;
        });
        return pool;
      })
      .catch((err) => {
        poolPromise = null;
        throw err;
      });
  }
  return poolPromise;
}

function bindInputs(request, params = {}) {
  for (const [key, value] of Object.entries(params)) {
    if (value && typeof value === 'object' && 'type' in value && 'value' in value) {
      request.input(key, value.type, value.value);
    } else {
      request.input(key, value);
    }
  }
  return request;
}

async function query(sqlText, params = {}) {
  const pool = await getPool();
  const request = bindInputs(pool.request(), params);
  return request.query(sqlText);
}

async function executeProc(procName, params = {}, outputs = {}) {
  const pool = await getPool();
  const request = bindInputs(pool.request(), params);
  for (const [key, type] of Object.entries(outputs)) {
    request.output(key, type);
  }
  return request.execute(procName);
}

async function withTransaction(callback) {
  const pool = await getPool();
  if (typeof pool.runInTransaction === 'function') {
    return pool.runInTransaction(callback);
  }
  const transaction = new sql.Transaction(pool);
  await transaction.begin();
  try {
    const txContext = {
      query: async (sqlText, params = {}) => {
        const req = bindInputs(new sql.Request(transaction), params);
        return req.query(sqlText);
      },
      executeProc: async (procName, params = {}, outputs = {}) => {
        const req = bindInputs(new sql.Request(transaction), params);
        for (const [key, type] of Object.entries(outputs)) {
          req.output(key, type);
        }
        return req.execute(procName);
      },
    };
    const result = await callback(txContext);
    await transaction.commit();
    return result;
  } catch (err) {
    try {
      await transaction.rollback();
    } catch (rollbackErr) {
      console.error('[DB Rollback Error]', rollbackErr.message);
    }
    throw err;
  }
}

async function closePool() {
  if (overridePool) {
    overridePool = null;
    return;
  }
  if (poolPromise) {
    const pool = await poolPromise;
    await pool.close();
    poolPromise = null;
  }
}

module.exports = {
  sql,
  getPool,
  query,
  executeProc,
  withTransaction,
  closePool,
  setPoolForTests,
};
