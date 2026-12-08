
// import axios, { AxiosError, InternalAxiosRequestConfig } from "axios";

// import {getAccessToken, setAccessToken} from "@/lib/access_token/customer_access_token";

// // DIRECT CALL API
// // const AUTH_URL = "http://localhost:3001/api/v1/customer-session/user-service";

// // CALL API THROUGH API-GATEWAY (NGINX)
// const AUTH_URL = "http://localhost/api/v1/customer-session/user-service";

// // Axios instance dùng chung cho các API Customer
// export const customerAxios = axios.create({
//   withCredentials: true,
//   timeout: 30000,
// });

// interface RetryConfig extends InternalAxiosRequestConfig {
//   _retry?: boolean;
// }

// interface RefreshResponse {
//   access_token: string;
//   token_type: "Bearer";
//   expires_in: number;
// }

// // Tự gắn Access Token vào request
// customerAxios.interceptors.request.use((config) => {
//   const token = getAccessToken();

//   if (token) {
//     config.headers.set("Authorization", `Bearer ${token}`);
//   }

//   return config;
// });

// // Chia sẻ một lần refresh giữa các request đồng thời
// let refreshPromise: Promise<string> | null = null;

// async function refreshCustomerToken(): Promise<string> {
//   if (!refreshPromise) {
//     refreshPromise = (async () => {
//       const sessionId = sessionStorage.getItem("customerSessionId");

//       if (!sessionId) {
//         throw new Error("Không tìm thấy customer session_id!");
//       }

//       const response = await axios.post<RefreshResponse>(
//         `${AUTH_URL}/refresh-access-token`,
//         { session_id: sessionId },
//         {
//           withCredentials: true,
//           timeout: 10000,
//         },
//       );

//       const token = response.data.access_token;

//       if (!token) {
//         throw new Error("Không nhận được Access Token mới");
//       }

//       setAccessToken(token);
//       return token;
//     })().finally(() => {
//       refreshPromise = null;
//     });
//   }

//   return refreshPromise;
// }

// // Nếu nhận 401, refresh token rồi thử lại request ban đầu
// // customerAxios.interceptors.response.use(
// //   (response) => response,

// //   async (error: AxiosError) => {
// //     const originalRequest = error.config as RetryConfig | undefined;

// //     if (
// //       error.response?.status !== 401 ||
// //       !originalRequest ||
// //       originalRequest._retry
// //     ) {
// //       return Promise.reject(error);
// //     }

// //     // Không refresh nếu chính request refresh bị lỗi
// //     if (originalRequest.url?.includes("/refresh")) {
// //       return Promise.reject(error);
// //     }

// //     originalRequest._retry = true;

// //     try {
// //       const newToken = await refreshCustomerToken();

// //       originalRequest.headers.set(
// //         "Authorization",
// //         `Bearer ${newToken}`,
// //       );

// //       return customerAxios(originalRequest);
// //     } catch (refreshError) {
// //       return Promise.reject(refreshError);
// //     }
// //   },
// // );

// const PUBLIC_ENDPOINTS = [
//   // REGISTER
//   "/register/otp-sending",
//   "/register/otp-resending",
//   "/register/otp-verifying",

//   // FORGOT PASSWORD
//   "/forgot-password/otp-sending",
//   "/forgot-password/otp-resending",
//   "/forgot-password/otp-verifying",
//   "/forgot-password/password-change",

//   // LOGIN
//   "/login",

//   // PRODUCT SERVICE
//   "/product-service/product-list",
//   "/product-service/brand-list",
//   "/product-service/product-detail",
//   "/product-service/compare-phones",
//   "/product-service/compare-laptops",
//   "/product-service/compare-tablets",
// ];

// customerAxios.interceptors.response.use(
//   (response) => response,

//   async (error: AxiosError) => {
//     const originalRequest = error.config as RetryConfig | undefined;

//     if (!originalRequest) {
//       return Promise.reject(error);
//     }

//     const isAuthEndpoint = PUBLIC_ENDPOINTS.some((endpoint) =>
//       originalRequest.url?.includes(endpoint),
//     );

//     if (isAuthEndpoint) {
//       return Promise.reject(error);
//     }

//     // Chỉ refresh khi nhận 401
//     if (
//       error.response?.status !== 401 ||
//       originalRequest._retry
//     ) {
//       return Promise.reject(error);
//     }

//     originalRequest._retry = true;

//     try {
//       const newToken = await refreshCustomerToken();

//       originalRequest.headers.set(
//         "Authorization",
//         `Bearer ${newToken}`,
//       );

//       return customerAxios(originalRequest);
//     } catch (refreshError) {
//       return Promise.reject(refreshError);
//     }
//   },
// );

import axios, {
  AxiosError,
  InternalAxiosRequestConfig,
} from "axios";

import {
  getAccessToken,
  setAccessToken,
} from "@/lib/access_token/customer_access_token";

// DIRECT CALL API
// const AUTH_URL = "http://localhost:3001/api/v1/customer-session/user-service";

// CALL API THROUGH API-GATEWAY (NGINX)
const AUTH_URL = "http://localhost/api/v1/customer-session/user-service";

// ============================================================
// PUBLIC ENDPOINTS
// ============================================================

const PUBLIC_ENDPOINTS = [
  // REGISTER
  "/register/otp-sending",
  "/register/otp-resending",
  "/register/otp-verifying",

  // FORGOT PASSWORD
  "/forgot-password/otp-sending",
  "/forgot-password/otp-resending",
  "/forgot-password/otp-verifying",
  "/forgot-password/password-change",

  // LOGIN
  "/login",

  // PRODUCT SERVICE
  "/product-service/product-list",
  "/product-service/brand-list",
  "/product-service/product-detail",
  "/product-service/compare-phones",
  "/product-service/compare-laptops",
  "/product-service/compare-tablets",
];

// ============================================================
// AXIOS INSTANCE
// ============================================================

export const customerAxios = axios.create({
  withCredentials: true,
  timeout: 180000,
});

interface RetryConfig extends InternalAxiosRequestConfig {
  _retry?: boolean;
}

interface RefreshResponse {
  access_token: string;
  token_type: "Bearer";
  expires_in: number;
}

// ============================================================
// HELPER FUNCTIONS
// ============================================================

function isPublicEndpoint(url?: string): boolean {
  const pathname = (url ?? "").split("?")[0];

  return PUBLIC_ENDPOINTS.some((endpoint) =>
    pathname.endsWith(endpoint),
  );
}

function isPublicProductEndpoint(url?: string): boolean {
  return (
    isPublicEndpoint(url) &&
    (url ?? "").includes("/product-service/")
  );
}

// ============================================================
// REQUEST INTERCEPTOR
// ============================================================

customerAxios.interceptors.request.use((config) => {
  // API công khai
  if (isPublicEndpoint(config.url)) {
    // Không đính kèm Access Token
    config.headers.delete("Authorization");

    // API công khai của Product Service không cần cookie
    if (isPublicProductEndpoint(config.url)) {
      config.withCredentials = false;
    }

    return config;
  }

  // API yêu cầu xác thực
  const token = getAccessToken();

  if (token) {
    config.headers.set("Authorization", `Bearer ${token}`);
  }

  return config;
});

// ============================================================
// REFRESH ACCESS TOKEN
// ============================================================

let refreshPromise: Promise<string> | null = null;

async function refreshCustomerToken(): Promise<string> {
  if (!refreshPromise) {
    refreshPromise = (async () => {
      const sessionId = sessionStorage.getItem(
        "customerSessionId",
      );

      if (!sessionId) {
        throw new Error(
          "Không tìm thấy customer session_id!",
        );
      }

      const response = await axios.post<RefreshResponse>(
        `${AUTH_URL}/refresh-access-token`,
        {
          session_id: sessionId,
        },
        {
          withCredentials: true,
          timeout: 10000,
        },
      );

      const token = response.data.access_token;

      if (!token) {
        throw new Error(
          "Không nhận được Access Token mới",
        );
      }

      setAccessToken(token);

      return token;
    })().finally(() => {
      refreshPromise = null;
    });
  }

  return refreshPromise;
}

// ============================================================
// RESPONSE INTERCEPTOR
// ============================================================

customerAxios.interceptors.response.use(
  (response) => response,

  async (error: AxiosError) => {
    const originalRequest = error.config as
      | RetryConfig
      | undefined;

    if (!originalRequest) {
      return Promise.reject(error);
    }

    // Không refresh token đối với API công khai
    if (isPublicEndpoint(originalRequest.url)) {
      return Promise.reject(error);
    }

    // Không refresh lại chính API refresh token
    if (
      originalRequest.url?.includes(
        "/refresh-access-token",
      )
    ) {
      return Promise.reject(error);
    }

    // Chỉ refresh khi nhận 401
    if (
      error.response?.status !== 401 ||
      originalRequest._retry
    ) {
      return Promise.reject(error);
    }

    originalRequest._retry = true;

    try {
      const newToken = await refreshCustomerToken();

      originalRequest.headers.set(
        "Authorization",
        `Bearer ${newToken}`,
      );

      return customerAxios(originalRequest);
    } catch (refreshError) {
      return Promise.reject(refreshError);
    }
  },
);