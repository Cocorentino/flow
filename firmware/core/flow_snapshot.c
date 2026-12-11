#include "flow_snapshot.h"
#include <string.h>

static bool text(const flow_json *d, int obj, const char *key, char *out, size_t cap) {
    return flow_json_string(d, flow_json_member(d, obj, key), out, cap, false, NULL);
}
static bool label(const flow_json *d, int obj, const char *key, char *out, bool *shortened) {
    size_t i;
    if (!flow_json_string(d, flow_json_member(d, obj, key), out, FLOW_LABEL_BYTES, true,
                          shortened) ||
        !out[0])
        return false;
    for (i = 0; out[i]; i++)
        if ((unsigned char)out[i] < 32)
            out[i] = ' ';
    return true;
}
static bool identifier(const char *s, size_t max) {
    size_t n = 0;
    if (!s || !*s)
        return false;
    for (; *s; s++) {
        char c = *s;
        if (!((c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') || (c >= '0' && c <= '9') ||
              c == '-' || c == '_' || c == ':') ||
            ++n > max)
            return false;
    }
    return true;
}
static bool uuid(const char *s) {
    size_t i;
    if (strlen(s) != 36)
        return false;
    for (i = 0; i < 36; i++) {
        char c = s[i];
        if (i == 8 || i == 13 || i == 18 || i == 23) {
            if (c != '-')
                return false;
        } else if (!((c >= '0' && c <= '9') || (c >= 'a' && c <= 'f') || (c >= 'A' && c <= 'F')))
            return false;
    }
    return true;
}
/* Gregorian day index; independent of libc locale, timezone and the board RTC. */
static int day_index(const char *s) {
    static const int months[] = {31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31};
    int y, m, day, i, total, limit;
    size_t n;
    if (strlen(s) != 10)
        return -1;
    for (n = 0; n < 10; n++) {
        if (n == 4 || n == 7) {
            if (s[n] != '-')
                return -1;
        } else if (s[n] < '0' || s[n] > '9')
            return -1;
    }
    y = (s[0] - '0') * 1000 + (s[1] - '0') * 100 + (s[2] - '0') * 10 + s[3] - '0';
    m = (s[5] - '0') * 10 + s[6] - '0';
    day = (s[8] - '0') * 10 + s[9] - '0';
    if (y < 1 || m < 1 || m > 12)
        return -1;
    limit = months[m - 1] + (m == 2 && y % 4 == 0 && (y % 100 != 0 || y % 400 == 0));
    if (day < 1 || day > limit)
        return -1;
    total = 365 * (y - 1) + (y - 1) / 4 - (y - 1) / 100 + (y - 1) / 400 + day - 1;
    for (i = 1; i < m; i++)
        total += months[i - 1] + (i == 2 && y % 4 == 0 && (y % 100 != 0 || y % 400 == 0));
    return total;
}
static bool date_field(const flow_json *d, int obj, const char *key, char out[11], bool empty) {
    if (!text(d, obj, key, out, 11))
        return false;
    return (empty && !out[0]) || day_index(out) >= 0;
}
static bool uint_field(const flow_json *d, int obj, const char *key, uint32_t *out) {
    return flow_json_uint(d, flow_json_member(d, obj, key), out);
}
static bool bool_field(const flow_json *d, int obj, const char *key, bool *out) {
    return flow_json_bool(d, flow_json_member(d, obj, key), out);
}
static bool array(const flow_json *d, int token) {
    return token >= 0 && token < d->count && d->tokens[token].type == FJ_ARRAY;
}
static bool digit(char c) {
    return c >= '0' && c <= '9';
}
static bool time_string(const char *s) {
    char date[11];
    size_t n = strlen(s), p = 16;
    if (n < 16 || n > 40 || s[10] != 'T' || s[13] != ':')
        return false;
    memcpy(date, s, 10);
    date[10] = 0;
    if (day_index(date) < 0 || s[11] < '0' || s[11] > '2' || !digit(s[12]) ||
        (s[11] == '2' && s[12] > '3') || s[14] < '0' || s[14] > '5' || !digit(s[15]))
        return false;
    if (p < n && s[p] == ':') {
        if (n - p < 3 || s[p + 1] < '0' || s[p + 1] > '5' || !digit(s[p + 2]))
            return false;
        p += 3;
        if (p < n && s[p] == '.') {
            size_t start = ++p;
            while (p < n && digit(s[p]))
                p++;
            if (p == start || p - start > 9)
                return false;
        }
    }
    if (p == n)
        return true;
    if (s[p] == 'Z')
        return p + 1 == n;
    return n - p == 6 && (s[p] == '+' || s[p] == '-') && s[p + 1] >= '0' && s[p + 1] <= '2' &&
           digit(s[p + 2]) && (s[p + 1] != '2' || s[p + 2] <= '3') && s[p + 3] == ':' &&
           s[p + 4] >= '0' && s[p + 4] <= '5' && digit(s[p + 5]);
}
static bool decode_item(const flow_json *d, int token, flow_item *item, const char *today) {
    char kind[16], mode[16];
    int data, a;
    unsigned i, count;
    uint32_t day;
    int current = day_index(today), start;
    if (!text(d, token, "kind", kind, sizeof(kind)) ||
        !text(d, token, "id", item->id, sizeof(item->id)) ||
        !uint_field(d, token, "revision", &item->revision) || item->revision == 0)
        return false;
    if (!strcmp(kind, "habit"))
        item->kind = FLOW_ITEM_HABIT;
    else if (!strcmp(kind, "check"))
        item->kind = FLOW_ITEM_CHECK;
    else if (!strcmp(kind, "task"))
        item->kind = FLOW_ITEM_TASK;
    else if (!strcmp(kind, "meal"))
        item->kind = FLOW_ITEM_MEAL;
    else if (!strcmp(kind, "shopping"))
        item->kind = FLOW_ITEM_SHOPPING;
    else
        return false;
    if (!identifier(item->id, item->kind == FLOW_ITEM_CHECK ? 160 : 100))
        return false;
    data = flow_json_member(d, token, "data");
    if (data < 0 || d->tokens[data].type != FJ_OBJECT)
        return false;
    if (item->kind != FLOW_ITEM_CHECK &&
        !label(d, data, item->kind == FLOW_ITEM_SHOPPING ? "name" : "title", item->title,
               &item->text_truncated))
        return false;
    switch (item->kind) {
    case FLOW_ITEM_HABIT:
        if (!date_field(d, data, "created", item->created, false) ||
            !uint_field(d, data, "checkRevision", &item->check_revision))
            return false;
        a = flow_json_member(d, data, "days");
        if (!array(d, a))
            return false;
        count = 0;
        for (i = (unsigned)a + 1; i < d->tokens[a].next; i = d->tokens[i].next) {
            if (++count > 7 || !flow_json_uint(d, (int)i, &day) || day > 6 ||
                (item->days & (1u << day)))
                return false;
            item->days |= (uint8_t)(1u << day);
        }
        if (!count)
            return false;
        item->active =
            day_index(item->created) <= current && (item->days & (1u << ((current + 1) % 7))) != 0;
        break;
    case FLOW_ITEM_CHECK:
        if (!text(d, data, "habitId", item->related_id, sizeof(item->related_id)) ||
            !identifier(item->related_id, 100) || !date_field(d, data, "date", item->date, false) ||
            !bool_field(d, data, "done", &item->done))
            return false;
        break;
    case FLOW_ITEM_TASK:
        if (!date_field(d, data, "created", item->created, false) ||
            !date_field(d, data, "due", item->date, true) ||
            !text(d, data, "repeat", mode, sizeof(mode)))
            return false;
        if (!strcmp(mode, "none"))
            item->repeat = FLOW_REPEAT_NONE;
        else if (!strcmp(mode, "daily"))
            item->repeat = FLOW_REPEAT_DAILY;
        else if (!strcmp(mode, "weekly"))
            item->repeat = FLOW_REPEAT_WEEKLY;
        else
            return false;
        a = flow_json_member(d, data, "doneDates");
        if (!array(d, a))
            return false;
        for (i = (unsigned)a + 1; i < d->tokens[a].next; i = d->tokens[i].next) {
            char completed[11];
            if (!flow_json_string(d, (int)i, completed, sizeof(completed), false, NULL) ||
                day_index(completed) < 0)
                return false;
            if (item->repeat == FLOW_REPEAT_NONE || !strcmp(completed, today))
                item->done = true;
        }
        start = day_index(item->date[0] ? item->date : item->created);
        item->active = !item->done && day_index(item->created) <= current && start <= current &&
                       (item->repeat != FLOW_REPEAT_WEEKLY || (current - start) % 7 == 0);
        break;
    case FLOW_ITEM_MEAL:
        if (!date_field(d, data, "week", item->date, false) ||
            !text(d, data, "status", mode, sizeof(mode)))
            return false;
        if (!strcmp(mode, "planned"))
            item->meal_state = FLOW_MEAL_PLANNED;
        else if (!strcmp(mode, "eaten"))
            item->meal_state = FLOW_MEAL_EATEN;
        else if (!strcmp(mode, "outside"))
            item->meal_state = FLOW_MEAL_OUTSIDE;
        else
            return false;
        start = day_index(item->date);
        item->active =
            item->meal_state == FLOW_MEAL_PLANNED && start <= current && current - start < 7;
        item->done = item->meal_state != FLOW_MEAL_PLANNED;
        break;
    case FLOW_ITEM_SHOPPING:
        if (!flow_json_number(d, flow_json_member(d, data, "quantity"), &item->quantity) ||
            item->quantity <= 0 || item->quantity > 100000 ||
            !text(d, data, "unit", item->unit, sizeof(item->unit)) ||
            !bool_field(d, data, "checked", &item->done))
            return false;
        if (strcmp(item->unit, "g") && strcmp(item->unit, "ml") &&
            strcmp(item->unit, "pi\xc3\xa8"
                               "ce"))
            return false;
        item->active = !item->done;
        break;
    default:
        return false;
    }
    return true;
}
bool flow_decode_dashboard(const char *json, size_t length, flow_dashboard *out, flow_json *d) {
    int a;
    unsigned i;
    size_t j, k;
    uint32_t limit;
    char status[16];
    if (!out || !d)
        return false;
    memset(out, 0, sizeof(*out));
    if (length > 24576 || !flow_json_parse(d, json, length) ||
        !date_field(d, 0, "date", out->date, false) ||
        !text(d, 0, "serverTime", out->server_time, sizeof(out->server_time)) ||
        !time_string(out->server_time) || !uint_field(d, 0, "limit", &limit) || limit == 0 ||
        limit > FLOW_ITEMS)
        return false;
    a = flow_json_member(d, 0, "records");
    if (!array(d, a))
        return false;
    for (i = (unsigned)a + 1; i < d->tokens[a].next; i = d->tokens[i].next) {
        flow_item *item;
        if (out->item_count >= limit)
            return false;
        item = &out->items[out->item_count];
        if (!decode_item(d, (int)i, item, out->date))
            return false;
        for (j = 0; j < out->item_count; j++)
            if (!strcmp(out->items[j].id, item->id))
                return false;
        out->item_count++;
    }
    a = flow_json_member(d, 0, "suggestions");
    if (!array(d, a))
        return false;
    for (i = (unsigned)a + 1; i < d->tokens[a].next; i = d->tokens[i].next) {
        flow_suggestion *s;
        if (out->suggestion_count >= FLOW_SUGGESTIONS)
            return false;
        s = &out->suggestions[out->suggestion_count];
        if (!text(d, (int)i, "id", s->id, sizeof(s->id)) || !uuid(s->id) ||
            !label(d, (int)i, "title", s->title, &s->text_truncated) ||
            !text(d, (int)i, "status", status, sizeof(status)))
            return false;
        if (!strcmp(status, "pending"))
            s->status = FLOW_PENDING;
        else if (!strcmp(status, "read"))
            s->status = FLOW_READ;
        else if (!strcmp(status, "accepted"))
            s->status = FLOW_ACCEPTED;
        else if (!strcmp(status, "rejected"))
            s->status = FLOW_REJECTED;
        else
            return false;
        for (j = 0; j < out->suggestion_count; j++)
            if (!strcmp(out->suggestions[j].id, s->id))
                return false;
        out->suggestion_count++;
    }
    for (j = 0; j < out->item_count; j++)
        if (out->items[j].kind == FLOW_ITEM_HABIT)
            for (k = 0; k < out->item_count; k++) {
                const flow_item *check = &out->items[k];
                if (check->kind == FLOW_ITEM_CHECK &&
                    !strcmp(check->related_id, out->items[j].id) &&
                    !strcmp(check->date, out->date)) {
                    if (check->revision != out->items[j].check_revision)
                        return false;
                    out->items[j].done = check->done;
                }
            }
    out->valid = true;
    return true;
}
bool flow_decode_weather(const char *json, size_t length, flow_weather *out, flow_json *d) {
    int token;
    if (!out || !d)
        return false;
    memset(out, 0, sizeof(*out));
    if (!flow_json_parse(d, json, length) || !text(d, 0, "city", out->city, sizeof(out->city)) ||
        !text(d, 0, "source", out->source, sizeof(out->source)))
        return false;
    token = flow_json_member(d, 0, "unavailable");
    if (token >= 0 && !flow_json_bool(d, token, &out->unavailable))
        return false;
    token = flow_json_member(d, 0, "stale");
    if (token >= 0 && !flow_json_bool(d, token, &out->stale))
        return false;
    if (!out->unavailable &&
        (!flow_json_number(d, flow_json_member(d, 0, "temperature"), &out->temperature) ||
         out->temperature < -100 || out->temperature > 80 ||
         !uint_field(d, 0, "code", &out->code) || out->code > 99 ||
         !text(d, 0, "time", out->time, sizeof(out->time)) || !time_string(out->time)))
        return false;
    out->valid = true;
    return true;
}
bool flow_decode_ack(const char *json, size_t length, flow_json *d) {
    bool ok, conflict = false;
    int token;
    char id[161];
    uint32_t rev;
    if (!flow_json_parse(d, json, length) || !bool_field(d, 0, "ok", &ok) || !ok ||
        flow_json_member(d, 0, "error") >= 0)
        return false;
    token = flow_json_member(d, 0, "conflict");
    if (token >= 0 && (!flow_json_bool(d, token, &conflict) || conflict))
        return false;
    token = flow_json_member(d, 0, "id");
    if (token >= 0 &&
        (!flow_json_string(d, token, id, sizeof(id), false, NULL) || !identifier(id, 160)))
        return false;
    token = flow_json_member(d, 0, "revision");
    if (token >= 0 && (!flow_json_uint(d, token, &rev) || rev == 0))
        return false;
    return true;
}
