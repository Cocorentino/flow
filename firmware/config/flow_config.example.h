#ifndef FLOW_CONFIG_H
#define FLOW_CONFIG_H
#define FLOW_API_HOST "YOUR_PROJECT.supabase.co"
#define FLOW_API_BASE "/functions/v1/device"
#define FLOW_POLL_MS 30000u
#define FLOW_WEATHER_POLL_MS 900000u
/* Provision privately at runtime. Never commit a real token to source control. */
/* A device token is scoped, revocable and expires after 90 days. */
/* Root CA PEM belongs in flash; maintain trust store for the deployed endpoint. */
#define FLOW_TLS_MIN_VERSION 0x0303 /* TLS 1.2, verify certificate AND hostname */
#endif
