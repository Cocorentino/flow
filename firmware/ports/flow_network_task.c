/* Integration contract for a CubeH7 FreeRTOS / lwIP / mbedTLS project.
 * This adapter compiles only AFTER the board functions below are provided.
 * Run on the network task, never the TouchGFX render task.
 */
#include "flow_client.h"
#include "flow_snapshot.h"
extern uint32_t board_monotonic_ms(void);
extern bool board_link_ready(void);
extern bool board_rtc_valid(void);
/* Must use HTTPS, verified root CA + hostname, finite connect/read timeouts,
 * reject redirects, decode HTTP chunked bodies, reject >32768 bytes.
 * The return value is the HTTP status, or 0 for transport errors.
 */
extern int board_https(const char *route, const char *body, char *response, size_t capacity);
/* Copy into a mutex-protected model or swap dedicated buffers before returning.
 * Never retain pointers to these staging buffers on the TouchGFX task. */
extern bool board_publish_dashboard(const flow_dashboard *snapshot);
extern void board_publish_weather(const flow_weather *weather);
extern void board_delay_ms(uint32_t ms);
extern void board_notify_status(flow_result result);
static char response[FLOW_RESPONSE_BYTES];
static flow_json scratch;
static flow_dashboard staging;
static flow_weather weather_snapshot;
static size_t response_length(void) {
    size_t n = 0;
    while (n < sizeof(response) && response[n])
        n++;
    return n;
}
void flow_network_task(void *argument) {
    flow_client *c = (flow_client *)argument;
    uint32_t poll = 0, weather = 0;
    bool first_poll = true, first_weather = true;
    for (;;) {
        uint32_t now = board_monotonic_ms();
        if (!board_link_ready() || !board_rtc_valid()) {
            board_delay_ms(1000);
            continue;
        }
        const flow_command *cmd = flow_next(c, now);
        if (cmd) {
            int status;
            response[0] = 0;
            status = board_https("/actions", cmd->json, response, sizeof(response));
            if (status >= 200 && status < 300 &&
                !flow_decode_ack(response, response_length(), &scratch))
                status = 502;
            board_notify_status(flow_response(c, status, now));
        }
        if (!c->blocked && (first_poll || (int32_t)(now - poll) >= 0)) {
            int status;
            response[0] = 0;
            status = board_https("/dashboard", NULL, response, sizeof(response));
            if (status == 200) {
                if (!flow_decode_dashboard(response, response_length(), &staging, &scratch) ||
                    !board_publish_dashboard(&staging))
                    board_notify_status(FLOW_INVALID);
            } else if (status == 401 || status == 403) {
                c->blocked = true;
                board_notify_status(FLOW_AUTH_REQUIRED);
            }
            poll = now + 30000u;
            first_poll = false;
        }
        if (!c->blocked && (first_weather || (int32_t)(now - weather) >= 0)) {
            int status;
            response[0] = 0;
            status = board_https("/weather", NULL, response, sizeof(response));
            if (status == 200) {
                if (flow_decode_weather(response, response_length(), &weather_snapshot, &scratch))
                    board_publish_weather(&weather_snapshot);
                else
                    board_notify_status(FLOW_INVALID);
            } else if (status == 401 || status == 403) {
                c->blocked = true;
                board_notify_status(FLOW_AUTH_REQUIRED);
            }
            weather = now + 900000u;
            first_weather = false;
        }
        board_delay_ms(100);
    }
}
