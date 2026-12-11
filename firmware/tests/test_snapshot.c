#include "flow_snapshot.h"
#include <assert.h>
#include <stdio.h>
#include <string.h>
static struct {
    uint32_t before;
    flow_json json;
    uint32_t after;
} scratch;
static struct {
    uint32_t before;
    flow_dashboard value;
    uint32_t after;
} dashboard;
static flow_weather weather;
static char buffer[FLOW_JSON_BYTES + 1];
static unsigned assertions;
#define CHECK(x)                                                                                   \
    do {                                                                                           \
        assert(x);                                                                                 \
        assertions++;                                                                              \
    } while (0)
static const char *sample =
    "{\"date\":\"2026-11-07\",\"serverTime\":\"2026-11-07T12:00:00.123456+00:00\",\"limit\":80,"
    "\"records\":["
    "{\"id\":\"habit-a\",\"kind\":\"habit\",\"revision\":2,\"data\":{\"title\":\"Prendre une "
    "douche\",\"days\":[6],\"created\":\"2026-11-01\",\"checkRevision\":1}},"
    "{\"id\":\"check:habit-a:2026-11-07\",\"kind\":\"check\",\"revision\":1,\"data\":{\"habitId\":"
    "\"habit-a\",\"date\":\"2026-11-07\",\"done\":true}},"
    "{\"id\":\"task-a\",\"kind\":\"task\",\"revision\":3,\"data\":{\"title\":\"D\u00e9j\u00e0 "
    "fait\",\"due\":\"\",\"created\":\"2026-11-01\",\"repeat\":\"none\",\"doneDates\":[\"2026-11-"
    "06\"]}},"
    "{\"id\":\"task-b\",\"kind\":\"task\",\"revision\":1,\"data\":{\"title\":\"Samedi\",\"due\":"
    "\"2026-10-31\",\"created\":\"2026-10-30\",\"repeat\":\"weekly\",\"doneDates\":[]}},"
    "{\"id\":\"meal-a\",\"kind\":\"meal\",\"revision\":1,\"data\":{\"title\":\"Riz\",\"week\":"
    "\"2026-11-02\",\"status\":\"planned\"}},"
    "{\"id\":\"shopping-a\",\"kind\":\"shopping\",\"revision\":1,\"data\":{\"name\":\"Riz\","
    "\"quantity\":90.5,\"unit\":\"g\",\"checked\":false}}],"
    "\"suggestions\":[{\"id\":\"11111111-1111-4111-8111-111111111111\",\"title\":\"Coucou "
    "\\uD83D\\uDC4B\",\"status\":\"read\"}]}";
static bool decode(const char *s) {
    return flow_decode_dashboard(s, strlen(s), &dashboard.value, &scratch.json);
}
static void replace(const char *old, const char *next) {
    const char *found = strstr(sample, old);
    size_t head;
    assert(found);
    head = (size_t)(found - sample);
    memcpy(buffer, sample, head);
    strcpy(buffer + head, next);
    strcpy(buffer + head + strlen(next), found + strlen(old));
}
int main(int argc, char **argv) {
    unsigned i;
    size_t n;
    char text[16];
    bool shortened;
    uint32_t integer;
    double number;
    const char *bad[] = {"",
                         " ",
                         "{",
                         "{\"ok\":true",
                         "{\"ok\":true,}",
                         "{\"ok\":true}x",
                         "{\"ok\":true}\n{}",
                         "{\"ok\":\"true\"}",
                         "{\"ok\":1}",
                         "{\"ok\":false}",
                         "{\"ok\":true,\"conflict\":true}",
                         "{\"ok\":true,\"error\":null}",
                         "{\"ok\":true,\"ok\":false}",
                         "{\"ok\":true,\"\\u006fk\":false}",
                         "{\"ok\":true,\"revision\":4294967296}",
                         "{\"ok\":true,\"revision\":-1}",
                         "{\"ok\":true,\"revision\":1e0}",
                         "<html>OK</html>",
                         "[true]",
                         "true",
                         "{\"ok\":true,\"x\":[1,]}",
                         "{\"ok\":true,\"x\":01}",
                         "{\"ok\":true,\"x\":NaN}",
                         "{\"ok\":true,\"x\":\"\\uD800\"}",
                         "{\"ok\":true,\"x\":\"\\uDC00\"}",
                         "{\"ok\":true,\"x\":\"\xc0\xaf\"}",
                         "{\"ok\":true,\"x\":\"\xed\xa0\x80\"}"};
    scratch.before = 0x12345678;
    scratch.after = 0x87654321;
    dashboard.before = 0x11223344;
    dashboard.after = 0x44332211;
    CHECK(flow_decode_ack("{\"ok\":true}", 11, &scratch.json));
    {
        const char *good = "{\"ok\":true,\"revision\":1,\"id\":\"task:abc\"}";
        CHECK(!flow_decode_ack(good, strlen(good) - 1, &scratch.json));
        CHECK(flow_decode_ack(good, strlen(good), &scratch.json));
    }
    for (i = 0; i < sizeof(bad) / sizeof(bad[0]); i++)
        CHECK(!flow_decode_ack(bad[i], strlen(bad[i]), &scratch.json));
    CHECK(!flow_json_parse(&scratch.json, NULL, 5));
    {
        const char *escaped = "\"\\u00e9\\uD83D\\uDC4B\"";
        CHECK(flow_json_parse(&scratch.json, escaped, strlen(escaped)));
    }
    CHECK(flow_json_string(&scratch.json, 0, text, sizeof(text), false, NULL));
    CHECK(strcmp(text, "\xc3\xa9\xf0\x9f\x91\x8b") == 0);
    CHECK(flow_json_string(&scratch.json, 0, text, 4, true, &shortened));
    CHECK(shortened && strcmp(text, "\xc3\xa9") == 0);
    CHECK(!flow_json_string(&scratch.json, 0, text, 4, false, NULL));
    CHECK(flow_json_parse(&scratch.json, "4294967295", 10));
    CHECK(flow_json_uint(&scratch.json, 0, &integer) && integer == UINT32_MAX);
    CHECK(flow_json_parse(&scratch.json, "1e999", 5));
    CHECK(!flow_json_number(&scratch.json, 0, &number));
    CHECK(flow_json_parse(&scratch.json, "-12.5e1", 7));
    CHECK(flow_json_number(&scratch.json, 0, &number) && number == -125.0);
    CHECK(decode(sample));
    CHECK(dashboard.value.valid && dashboard.value.item_count == 6);
    CHECK(dashboard.value.items[0].active && dashboard.value.items[0].done);
    CHECK(dashboard.value.items[2].done && !dashboard.value.items[2].active);
    CHECK(dashboard.value.items[3].active);
    CHECK(dashboard.value.items[4].active);
    CHECK(dashboard.value.items[5].quantity == 90.5);
    CHECK(dashboard.value.suggestion_count == 1 &&
          dashboard.value.suggestions[0].status == FLOW_READ);
    replace("2026-11-07", "2026-02-30");
    CHECK(!decode(buffer) && !dashboard.value.valid);
    replace("12:00:00.123456+00:00", "12:00:00junk");
    CHECK(!decode(buffer));
    replace("\"checkRevision\":1", "\"checkRevision\":2");
    CHECK(!decode(buffer));
    replace("\"quantity\":90.5", "\"quantity\":100001");
    CHECK(!decode(buffer));
    replace("\"kind\":\"habit\"", "\"kind\":\"health\"");
    CHECK(!decode(buffer));
    replace("\"days\":[6]", "\"days\":[6,6]");
    CHECK(!decode(buffer));
    replace("\"id\":\"task-b\"", "\"id\":\"task-a\"");
    CHECK(!decode(buffer));
    replace("\"repeat\":\"weekly\"", "\"repeat\":\"unknown\"");
    CHECK(!decode(buffer));
    for (n = 0; n < strlen(sample); n++)
        CHECK(!flow_decode_dashboard(sample, n, &dashboard.value, &scratch.json));
    /* Fixed bounds: 80 records pass; 81 and token/depth exhaustion fail. */
    strcpy(
        buffer,
        "{\"date\":\"2026-11-07\",\"serverTime\":\"2026-11-07T12:00Z\",\"limit\":80,\"records\":[");
    for (i = 0; i < 80; i++) {
        size_t used = strlen(buffer);
        (void)snprintf(buffer + used, sizeof(buffer) - used,
                       "%s{\"id\":\"s%u\",\"kind\":\"shopping\",\"revision\":1,\"data\":{\"name\":"
                       "\"Riz\",\"quantity\":1,\"unit\":\"g\",\"checked\":false}}",
                       i ? "," : "", i);
    }
    strcat(buffer, "],\"suggestions\":[]}");
    CHECK(decode(buffer) && dashboard.value.item_count == 80);
    {
        char *limit = strstr(buffer, "\"limit\":80");
        limit[8] = '7';
        limit[9] = '9';
        CHECK(!decode(buffer));
    }
    memset(buffer, '[', 14);
    memset(buffer + 14, ']', 14);
    CHECK(!flow_json_parse(&scratch.json, buffer, 28));
    buffer[0] = '[';
    for (i = 0; i < 4096; i++) {
        buffer[1 + 2 * i] = '0';
        buffer[2 + 2 * i] = ',';
    }
    buffer[8192] = ']';
    CHECK(!flow_json_parse(&scratch.json, buffer, 8193));
    {
        const char *s = "{\"city\":\"Maribor\",\"source\":\"Open-Meteo\",\"temperature\":-3.5,"
                        "\"code\":2,\"time\":\"2026-11-07T12:00\",\"stale\":true}";
        CHECK(flow_decode_weather(s, strlen(s), &weather, &scratch.json) && weather.valid &&
              weather.stale && weather.temperature == -3.5);
    }
    {
        const char *s = "{\"city\":\"Maribor\",\"source\":\"Open-Meteo\",\"unavailable\":true}";
        CHECK(flow_decode_weather(s, strlen(s), &weather, &scratch.json) && weather.unavailable);
    }
    CHECK(!flow_decode_weather("{}", 2, &weather, &scratch.json));
    strcpy(buffer, "{\"ok\":true,\"revision\":2,\"id\":\"check:");
    n = strlen(buffer);
    memset(buffer + n, 'h', 100);
    strcpy(buffer + n + 100, ":2026-11-07\"}");
    CHECK(flow_decode_ack(buffer, strlen(buffer), &scratch.json));
    /* Deterministic mutations stress bounds; valid mutations need not be rejected. */
    for (i = 0; i < 1000; i++) {
        strcpy(buffer, sample);
        n = (i * 997u) % strlen(buffer);
        buffer[n] = (char)(i % 127u);
        (void)flow_decode_dashboard(buffer, strlen(sample), &dashboard.value, &scratch.json);
    }
    CHECK(scratch.before == 0x12345678 && scratch.after == 0x87654321);
    CHECK(dashboard.before == 0x11223344 && dashboard.after == 0x44332211);
    if (argc > 1) {
        FILE *file = fopen(argv[1], "rb");
        CHECK(file != NULL);
        n = fread(buffer, 1, sizeof(buffer), file);
        CHECK(!ferror(file));
        fclose(file);
        CHECK(n > 0 && n < sizeof(buffer));
        CHECK(flow_decode_dashboard(buffer, n, &dashboard.value, &scratch.json));
        printf("Contrat SQL reel : %lu elements decodes.\n",
               (unsigned long)dashboard.value.item_count);
    }
    printf("Decodeur portable : %u assertions et 1000 mutations executees. Scratch %lu octets, "
           "dashboard %lu octets.\n",
           assertions, (unsigned long)sizeof(flow_json), (unsigned long)sizeof(flow_dashboard));
    return 0;
}
