const axios = require('axios');
const { loadEnv } = require('./loadEnv');

loadEnv();

const BASE_URL = process.env.EVALUATION_BASE_URL || 'http://20.207.122.201/evaluation-service';
let cachedToken = process.env.EVALUATION_ACCESS_TOKEN || process.env.ACCESS_TOKEN || process.env.AUTH_TOKEN || '';

function getTimeoutMs() {
    const timeout = Number(process.env.EVALUATION_TIMEOUT_MS);
    return Number.isFinite(timeout) && timeout > 0 && timeout < 120000 ? timeout : 15000;
}

function getAccessToken() {
    return cachedToken || process.env.EVALUATION_ACCESS_TOKEN || process.env.ACCESS_TOKEN || process.env.AUTH_TOKEN || '';
}

function decodeJwtPayload(token) {
    try {
        const [, payload] = token.split('.');
        if (!payload) return null;
        return JSON.parse(Buffer.from(payload.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8'));
    } catch (error) {
        return null;
    }
}

function getAuthPayload() {
    const envPayload = {
        email: process.env.EVALUATION_EMAIL,
        name: process.env.EVALUATION_NAME,
        rollNo: process.env.EVALUATION_ROLL_NO,
        accessCode: process.env.EVALUATION_ACCESS_CODE,
        clientID: process.env.EVALUATION_CLIENT_ID,
        clientSecret: process.env.EVALUATION_CLIENT_SECRET
    };

    if (Object.values(envPayload).every(Boolean)) {
        return envPayload;
    }

    const tokenPayload = decodeJwtPayload(getAccessToken());
    const jwtPayload = tokenPayload && {
        email: tokenPayload.email,
        name: tokenPayload.name,
        rollNo: tokenPayload.rollNo,
        accessCode: tokenPayload.accessCode,
        clientID: tokenPayload.clientID,
        clientSecret: tokenPayload.clientSecret
    };

    return jwtPayload && Object.values(jwtPayload).every(Boolean) ? jwtPayload : null;
}

async function fetchAccessToken() {
    const payload = getAuthPayload();
    if (!payload) return '';

    const response = await axios.post(`${BASE_URL}/auth`, payload, {
        proxy: false,
        timeout: getTimeoutMs()
    });

    cachedToken = response.data.access_token || response.data.accessToken || '';
    return cachedToken;
}

async function requireAccessToken() {
    const token = getAccessToken() || await fetchAccessToken();
    if (!token) {
        const error = new Error("Missing evaluation credentials. Set EVALUATION_ACCESS_TOKEN, or set EVALUATION_EMAIL, EVALUATION_NAME, EVALUATION_ROLL_NO, EVALUATION_ACCESS_CODE, EVALUATION_CLIENT_ID, and EVALUATION_CLIENT_SECRET.");
        error.statusCode = 401;
        throw error;
    }
    return token;
}

async function getHeaders() {
    return { Authorization: `Bearer ${await requireAccessToken()}` };
}

async function get(path) {
    try {
        const response = await axios.get(`${BASE_URL}${path}`, {
            headers: await getHeaders(),
            proxy: false,
            timeout: getTimeoutMs()
        });
        return response.data;
    } catch (error) {
        if (error.response?.status !== 401) throw error;
        cachedToken = '';
        await fetchAccessToken();
        const response = await axios.get(`${BASE_URL}${path}`, {
            headers: await getHeaders(),
            proxy: false,
            timeout: getTimeoutMs()
        });
        return response.data;
    }
}

async function post(path, payload) {
    try {
        const response = await axios.post(`${BASE_URL}${path}`, payload, {
            headers: await getHeaders(),
            proxy: false,
            timeout: getTimeoutMs()
        });
        return response.data;
    } catch (error) {
        if (error.response?.status !== 401) throw error;
        cachedToken = '';
        await fetchAccessToken();
        const response = await axios.post(`${BASE_URL}${path}`, payload, {
            headers: await getHeaders(),
            proxy: false,
            timeout: getTimeoutMs()
        });
        return response.data;
    }
}

module.exports = { BASE_URL, get, post, getAccessToken };
