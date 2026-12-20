export const API_ENDPOINTS = {
  AUTH: {
    LOGIN: '/auth/login',
    REGISTER: '/auth/register',
    PROFILE: '/auth/profile',
  },
  DASHBOARD: {
    SUMMARY: '/dashboard',
  },
  USERS: {
    LIST: '/users',
    CREATE: '/users',
    UPDATE: (id) => `/users/${id}`,
    DELETE: (id) => `/users/${id}`,
  },
  SHIFTS: {
    LIST: '/shifts',
    ACTIVE: '/shifts/active',
    OPEN: '/shifts/open',
    CLOSE: (id) => `/shifts/${id}/close`,
  },
  CONSIGNORS: {
    LIST: '/consignors',
    CREATE: '/consignors',
    UPDATE: (id) => `/consignors/${id}`,
    DELETE: (id) => `/consignors/${id}`,
  },
  PRODUCTS: {
    LIST: '/products',
    CREATE: '/products',
    UPDATE: (id) => `/products/${id}`,
    DELETE: (id) => `/products/${id}`,
  },
  CONSIGNMENTS: {
    LIST: '/consignments',
    DETAIL: (id) => `/consignments/${id}`,
    CREATE: '/consignments',
    SETTLE: (id) => `/consignments/${id}/settle`,
    PAY: (id) => `/consignments/${id}/pay`,
    DELETE: (id) => `/consignments/${id}`,
  },
  TRANSACTIONS: {
    LIST: '/transactions',
    DETAIL: (id) => `/transactions/${id}`,
    CREATE: '/transactions',
    UPDATE: (id) => `/transactions/${id}`,
    DELETE: (id) => `/transactions/${id}`,
  },
  REPORTS: {
    SUMMARY: '/reports/summary',
    EXPORT: '/reports/export',
  },
  SETTINGS: {
    GET: '/settings',
    UPDATE: '/settings',
  },
};
