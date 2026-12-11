#include "flow_json.h"
#include <string.h>
#include <math.h>

static bool digit(char c) {
    return c >= '0' && c <= '9';
}
static void space(const flow_json *d, size_t *p) {
    while (*p < d->length && (d->text[*p] == ' ' || d->text[*p] == '\t' || d->text[*p] == '\r' ||
                              d->text[*p] == '\n'))
        (*p)++;
}
static bool hex4(const flow_json *d, size_t *p, uint32_t *out) {
    unsigned i;
    uint32_t v = 0;
    for (i = 0; i < 4; i++) {
        char c;
        unsigned n;
        if (*p >= d->length)
            return false;
        c = d->text[(*p)++];
        if (digit(c))
            n = (unsigned)(c - '0');
        else if (c >= 'a' && c <= 'f')
            n = (unsigned)(c - 'a' + 10);
        else if (c >= 'A' && c <= 'F')
            n = (unsigned)(c - 'A' + 10);
        else
            return false;
        v = (v << 4) | n;
    }
    *out = v;
    return true;
}
/* Decode one scalar, rejecting malformed UTF-8, overlong encodings and isolated surrogates. */
static bool scalar(const flow_json *d, size_t *p, uint32_t *out) {
    unsigned char c;
    uint32_t cp, min;
    unsigned n, i;
    if (*p >= d->length)
        return false;
    c = (unsigned char)d->text[(*p)++];
    if (c == '\\') {
        if (*p >= d->length)
            return false;
        c = (unsigned char)d->text[(*p)++];
        switch (c) {
        case '"':
        case '\\':
        case '/':
            *out = c;
            return true;
        case 'b':
            *out = 8;
            return true;
        case 'f':
            *out = 12;
            return true;
        case 'n':
            *out = 10;
            return true;
        case 'r':
            *out = 13;
            return true;
        case 't':
            *out = 9;
            return true;
        case 'u':
            if (!hex4(d, p, &cp))
                return false;
            if (cp >= 0xd800 && cp <= 0xdbff) {
                uint32_t low;
                if (*p + 2 > d->length || d->text[*p] != '\\' || d->text[*p + 1] != 'u')
                    return false;
                *p += 2;
                if (!hex4(d, p, &low) || low < 0xdc00 || low > 0xdfff)
                    return false;
                cp = 0x10000 + ((cp - 0xd800) << 10) + (low - 0xdc00);
            } else if (cp >= 0xdc00 && cp <= 0xdfff)
                return false;
            *out = cp;
            return true;
        default:
            return false;
        }
    }
    if (c < 0x20)
        return false;
    if (c < 0x80) {
        *out = c;
        return true;
    }
    if (c >= 0xc2 && c <= 0xdf) {
        n = 1;
        cp = c & 31u;
        min = 0x80;
    } else if (c >= 0xe0 && c <= 0xef) {
        n = 2;
        cp = c & 15u;
        min = 0x800;
    } else if (c >= 0xf0 && c <= 0xf4) {
        n = 3;
        cp = c & 7u;
        min = 0x10000;
    } else
        return false;
    for (i = 0; i < n; i++) {
        if (*p >= d->length)
            return false;
        c = (unsigned char)d->text[(*p)++];
        if ((c & 0xc0) != 0x80)
            return false;
        cp = (cp << 6) | (c & 63u);
    }
    if (cp < min || cp > 0x10ffff || (cp >= 0xd800 && cp <= 0xdfff))
        return false;
    *out = cp;
    return true;
}
static unsigned utf8(uint32_t cp, char bytes[4]) {
    if (cp < 0x80) {
        bytes[0] = (char)cp;
        return 1;
    }
    if (cp < 0x800) {
        bytes[0] = (char)(0xc0 | (cp >> 6));
        bytes[1] = (char)(0x80 | (cp & 63));
        return 2;
    }
    if (cp < 0x10000) {
        bytes[0] = (char)(0xe0 | (cp >> 12));
        bytes[1] = (char)(0x80 | ((cp >> 6) & 63));
        bytes[2] = (char)(0x80 | (cp & 63));
        return 3;
    }
    bytes[0] = (char)(0xf0 | (cp >> 18));
    bytes[1] = (char)(0x80 | ((cp >> 12) & 63));
    bytes[2] = (char)(0x80 | ((cp >> 6) & 63));
    bytes[3] = (char)(0x80 | (cp & 63));
    return 4;
}
bool flow_json_string(const flow_json *d, int token, char *out, size_t cap, bool truncate,
                      bool *shortened) {
    size_t p, written = 0;
    bool cut = false;
    if (!out || !cap || token < 0 || token >= d->count || d->tokens[token].type != FJ_STRING)
        return false;
    p = d->tokens[token].start;
    while (p < d->tokens[token].end) {
        uint32_t cp;
        char bytes[4];
        unsigned n;
        if (!scalar(d, &p, &cp) || cp == 0 || p > d->tokens[token].end)
            return false;
        n = utf8(cp, bytes);
        if (cut || written + n >= cap) {
            if (!truncate)
                return false;
            cut = true;
        } else {
            memcpy(out + written, bytes, n);
            written += n;
        }
    }
    out[written] = 0;
    if (shortened)
        *shortened = cut;
    return true;
}
static int value(flow_json *, size_t *, unsigned);
static int string_token(flow_json *d, size_t *p) {
    int id;
    uint32_t cp;
    if (*p >= d->length || d->text[*p] != '"' || d->count >= FLOW_JSON_TOKENS)
        return -1;
    id = d->count++;
    d->tokens[id].type = FJ_STRING;
    d->tokens[id].start = (uint16_t)++(*p);
    while (*p < d->length && d->text[*p] != '"')
        if (!scalar(d, p, &cp))
            return -1;
    if (*p >= d->length)
        return -1;
    d->tokens[id].end = (uint16_t)(*p);
    (*p)++;
    d->tokens[id].next = d->count;
    return id;
}
static int value(flow_json *d, size_t *p, unsigned depth) {
    int id;
    char c;
    size_t start;
    space(d, p);
    if (*p >= d->length || depth > FLOW_JSON_DEPTH || d->count >= FLOW_JSON_TOKENS)
        return -1;
    c = d->text[*p];
    if (c == '"')
        return string_token(d, p);
    id = d->count++;
    start = *p;
    d->tokens[id].start = (uint16_t)start;
    if (c == '{' || c == '[') {
        uint16_t keys[32];
        unsigned key_count = 0;
        char closing = c == '{' ? '}' : ']';
        d->tokens[id].type = (uint8_t)(c == '{' ? FJ_OBJECT : FJ_ARRAY);
        (*p)++;
        space(d, p);
        if (*p < d->length && d->text[*p] == closing)
            (*p)++;
        else
            for (;;) {
                if (c == '{') {
                    int key;
                    unsigned k;
                    char name[65], previous[65];
                    if (key_count >= 32)
                        return -1;
                    key = string_token(d, p);
                    if (key < 0 || !flow_json_string(d, key, name, sizeof(name), false, NULL))
                        return -1;
                    for (k = 0; k < key_count; k++) {
                        if (!flow_json_string(d, keys[k], previous, sizeof(previous), false,
                                              NULL) ||
                            strcmp(name, previous) == 0)
                            return -1;
                    }
                    keys[key_count++] = (uint16_t)key;
                    space(d, p);
                    if (*p >= d->length || d->text[(*p)++] != ':')
                        return -1;
                }
                if (value(d, p, depth + 1) < 0)
                    return -1;
                space(d, p);
                if (*p >= d->length)
                    return -1;
                if (d->text[*p] == closing) {
                    (*p)++;
                    break;
                }
                if (d->text[(*p)++] != ',')
                    return -1;
                space(d, p);
            }
    } else if (c == 't' || c == 'f' || c == 'n') {
        const char *literal = c == 't' ? "true" : c == 'f' ? "false" : "null";
        size_t n = strlen(literal);
        if (d->length - *p < n || memcmp(d->text + *p, literal, n))
            return -1;
        *p += n;
        d->tokens[id].type = (uint8_t)(c == 't' ? FJ_TRUE : c == 'f' ? FJ_FALSE : FJ_NULL);
    } else {
        d->tokens[id].type = FJ_NUMBER;
        if (c == '-')
            (*p)++;
        if (*p >= d->length)
            return -1;
        if (d->text[*p] == '0')
            (*p)++;
        else {
            if (d->text[*p] < '1' || d->text[*p] > '9')
                return -1;
            while (*p < d->length && digit(d->text[*p]))
                (*p)++;
        }
        if (*p < d->length && d->text[*p] == '.') {
            (*p)++;
            if (*p >= d->length || !digit(d->text[*p]))
                return -1;
            while (*p < d->length && digit(d->text[*p]))
                (*p)++;
        }
        if (*p < d->length && (d->text[*p] == 'e' || d->text[*p] == 'E')) {
            (*p)++;
            if (*p < d->length && (d->text[*p] == '+' || d->text[*p] == '-'))
                (*p)++;
            if (*p >= d->length || !digit(d->text[*p]))
                return -1;
            while (*p < d->length && digit(d->text[*p]))
                (*p)++;
        }
    }
    d->tokens[id].end = (uint16_t)*p;
    d->tokens[id].next = d->count;
    return id;
}
bool flow_json_parse(flow_json *d, const char *text, size_t length) {
    size_t p = 0;
    if (!d)
        return false;
    d->count = 0;
    d->text = text;
    d->length = length;
    if (!text || !length || length > FLOW_JSON_BYTES)
        return false;
    if (value(d, &p, 0) < 0) {
        d->count = 0;
        return false;
    }
    space(d, &p);
    if (p != length) {
        d->count = 0;
        return false;
    }
    return true;
}
int flow_json_member(const flow_json *d, int object, const char *key) {
    unsigned i;
    char name[65];
    if (object < 0 || object >= d->count || d->tokens[object].type != FJ_OBJECT)
        return -1;
    for (i = (unsigned)object + 1; i < d->tokens[object].next; i = d->tokens[i + 1].next) {
        if (!flow_json_string(d, (int)i, name, sizeof(name), false, NULL))
            return -1;
        if (strcmp(name, key) == 0)
            return (int)i + 1;
    }
    return -1;
}
bool flow_json_uint(const flow_json *d, int token, uint32_t *out) {
    size_t p;
    uint32_t n = 0;
    if (!out || token < 0 || token >= d->count || d->tokens[token].type != FJ_NUMBER)
        return false;
    for (p = d->tokens[token].start; p < d->tokens[token].end; p++) {
        unsigned v;
        if (!digit(d->text[p]))
            return false;
        v = (unsigned)(d->text[p] - '0');
        if (n > (UINT32_MAX - v) / 10u)
            return false;
        n = n * 10u + v;
    }
    *out = n;
    return true;
}
bool flow_json_number(const flow_json *d, int token, double *out) {
    size_t p, end;
    double v = 0;
    int fraction = 0, exponent = 0, scale;
    bool negative = false, fractional = false, negative_exp = false;
    if (!out || token < 0 || token >= d->count || d->tokens[token].type != FJ_NUMBER)
        return false;
    p = d->tokens[token].start;
    end = d->tokens[token].end;
    if (end - p >= 48)
        return false;
    if (d->text[p] == '-') {
        negative = true;
        p++;
    }
    while (p < end && (digit(d->text[p]) || d->text[p] == '.')) {
        char c = d->text[p++];
        if (c == '.')
            fractional = true;
        else {
            v = v * 10 + (c - '0');
            if (fractional)
                fraction++;
        }
    }
    if (p < end) {
        p++;
        if (p < end && (d->text[p] == '+' || d->text[p] == '-'))
            negative_exp = d->text[p++] == '-';
        while (p < end) {
            exponent = exponent * 10 + (d->text[p++] - '0');
            if (exponent > 400)
                return false;
        }
    }
    scale = (negative_exp ? -exponent : exponent) - fraction;
    while (scale > 0) {
        v *= 10;
        scale--;
    }
    while (scale < 0) {
        v /= 10;
        scale++;
    }
    if (!isfinite(v))
        return false;
    *out = negative ? -v : v;
    return true;
}
bool flow_json_bool(const flow_json *d, int token, bool *out) {
    if (!out || token < 0 || token >= d->count)
        return false;
    if (d->tokens[token].type != FJ_TRUE && d->tokens[token].type != FJ_FALSE)
        return false;
    *out = d->tokens[token].type == FJ_TRUE;
    return true;
}
