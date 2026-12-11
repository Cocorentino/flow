#ifndef FLOW_CLIENT_H
#define FLOW_CLIENT_H
#include <stdint.h>
#include <stddef.h>
#include <stdbool.h>
#ifdef __cplusplus
extern "C" {
#endif
#define FLOW_QUEUE_CAPACITY 16
#define FLOW_COMMAND_BYTES 640
#define FLOW_RESPONSE_BYTES 32768
#define FLOW_SNAPSHOT_VERSION 1
typedef enum { FLOW_OK=0,FLOW_FULL,FLOW_INVALID,FLOW_STORAGE_ERROR,FLOW_AUTH_REQUIRED,FLOW_CONFLICT,FLOW_NETWORK_ERROR } flow_result;
typedef enum { FLOW_HOME=0,FLOW_ROUTINES,FLOW_MEALS,FLOW_SHOPPING,FLOW_TASKS,FLOW_FAMILY } flow_screen;
typedef struct { char uuid[37];char json[FLOW_COMMAND_BYTES]; } flow_command;
typedef struct { uint32_t magic,version,count;flow_command commands[FLOW_QUEUE_CAPACITY];uint32_t crc; } flow_journal;
typedef struct {
 /* Atomic durable write: two flash slots + sequence + CRC, or temp-file/fsync/rename.
    Return false on ANY failure. Called before a touch is acknowledged. */
 bool (*persist)(const flow_journal* snapshot,void* user);
 bool (*random_bytes)(uint8_t* bytes,size_t size,void* user);
 void (*diagnostic)(const char* code,void* user); /* Never log tokens or response bodies. */
 void* user;
} flow_hooks;
typedef struct { flow_journal journal;flow_hooks hooks;uint32_t next_attempt_ms,backoff_ms;bool blocked,conflict,retry_scheduled; } flow_client;
void flow_init(flow_client*,flow_hooks);
flow_result flow_restore(flow_client*,const flow_journal*);
flow_result flow_enqueue_task(flow_client*,const char* title);
flow_result flow_enqueue_set(flow_client*,const char* action,const char* id,uint32_t revision,uint32_t check_revision,const char* date,bool done);
const flow_command* flow_next(flow_client*,uint32_t now_ms);
/* 2xx: remove only after persisting ack. 409: retain until explicit resolution.
   401/403: retain and block; 429/network/5xx: exponential retry, same UUID. */
flow_result flow_response(flow_client*,int status,uint32_t now_ms);
flow_result flow_discard_conflict(flow_client*); /* explicit user choice only */
void flow_credentials_changed(flow_client*);
uint32_t flow_crc32(const void*,size_t);
#ifdef __cplusplus
}
#endif
#endif
