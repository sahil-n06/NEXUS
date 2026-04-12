import axios from 'axios';
import { getAuthToken } from './auth';

// Create axios instance with custom config
const VITE_API_URL = import.meta.env.VITE_API_URL;

export const axiosInstance = axios.create({
  baseURL: VITE_API_URL, 
  timeout: 10000,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Add a request interceptor to include standard headers
axiosInstance.interceptors.request.use(
  (config) => {
    config.headers = {
      ...config.headers,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    };
    return config;
  },
  (error) => Promise.reject(error)
);

// Add a response interceptor to handle errors (no auth redirect)
axiosInstance.interceptors.response.use(
  (response) => response,
  (error) => Promise.reject(error)
);