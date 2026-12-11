#ifndef FLOW_JSON_H
#define FLOW_JSON_H
#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>
#ifdef __cplusplus
extern "C" {
#endif
#define FLOW_JSON_TOKENS 4096
#define FLOW_JSON_BYTES 32768
#define FLOW_JSON_DEPTH 12
typedef enum {
    FJ_OBJECT = 1,
    FJ_ARRAY,
    FJ_STRING,
    FJ_NUMBER,
    FJ_TRUE,
    FJ_FALSE,
    FJ_NULL
} flow_json_type;
typedef struct {
    uint16_t start, end, next;
    uint8_t type;
} flow_json_token;
/* Caller-owned scratch memory. Keep static or in a designated RAM section, not on the RTOS stack.
 * Input must remain alive until decoding ends. No allocation and no borrowed output strings. */
typedef struct {
    const char *text;
    size_t length;
    uint16_t count;
    flow_json_token tokens[FLOW_JSON_TOKENS];
} flow_json;
bool flow_json_parse(flow_json *, const char *, size_t);
int flow_json_member(const flow_json *, int object, const char *key);
bool flow_json_string(const flow_json *, int token, char *out, size_t capacity, bool allow_truncate,
                      bool *truncated);
bool flow_json_uint(const flow_json *, int token, uint32_t *out);
bool flow_json_number(const flow_json *, int token, double *out);
bool flow_json_bool(const flow_json *, int token, bool *out);
#ifdef __cplusplus
}
#endif
#endif
