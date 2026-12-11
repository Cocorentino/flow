#ifndef FLOW_SNAPSHOT_H
#define FLOW_SNAPSHOT_H
#include "flow_json.h"
#ifdef __cplusplus
extern "C" {
#endif
#define FLOW_ITEMS 80
#define FLOW_SUGGESTIONS 5
#define FLOW_LABEL_BYTES 321
typedef enum {
    FLOW_ITEM_HABIT,
    FLOW_ITEM_CHECK,
    FLOW_ITEM_TASK,
    FLOW_ITEM_MEAL,
    FLOW_ITEM_SHOPPING
} flow_item_kind;
typedef enum { FLOW_REPEAT_NONE, FLOW_REPEAT_DAILY, FLOW_REPEAT_WEEKLY } flow_repeat;
typedef enum { FLOW_MEAL_PLANNED, FLOW_MEAL_EATEN, FLOW_MEAL_OUTSIDE } flow_meal_state;
typedef enum { FLOW_PENDING, FLOW_READ, FLOW_ACCEPTED, FLOW_REJECTED } flow_suggestion_state;
typedef struct {
    char id[161], title[FLOW_LABEL_BYTES], related_id[101], date[11], created[11], unit[8];
    uint32_t revision, check_revision;
    double quantity;
    uint8_t days;
    flow_item_kind kind;
    flow_repeat repeat;
    flow_meal_state meal_state;
    bool done, active, text_truncated;
} flow_item;
typedef struct {
    char id[37], title[FLOW_LABEL_BYTES];
    flow_suggestion_state status;
    bool text_truncated;
} flow_suggestion;
typedef struct {
    char date[11], server_time[41];
    size_t item_count, suggestion_count;
    flow_item items[FLOW_ITEMS];
    flow_suggestion suggestions[FLOW_SUGGESTIONS];
    bool valid;
} flow_dashboard;
typedef struct {
    char city[41], time[41], source[41];
    double temperature;
    uint32_t code;
    bool unavailable, stale, valid;
} flow_weather;
/* Decode into a staging buffer. Publish/copy only on true. On failure, out->valid is false.
 * No pointers into the HTTP body survive; the body and scratch may then be reused.
 * Labels longer than 320 UTF-8 bytes are shortened at a scalar boundary. IDs never are. */
bool flow_decode_dashboard(const char *, size_t, flow_dashboard *, flow_json *scratch);
bool flow_decode_weather(const char *, size_t, flow_weather *, flow_json *scratch);
bool flow_decode_ack(const char *, size_t, flow_json *scratch);
#ifdef __cplusplus
}
#endif
#endif
