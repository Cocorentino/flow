/* Optional adapter for the mbedTLS 2.x branch supplied by CubeH7.
 * Requires lwIP socket/net_sockets compatibility and the board hooks below.
 * NOT compiled or tested against the STM32 BSP in this delivery.
 */
#include "flow_client.h"
#include <mbedtls/ssl.h>
#include <mbedtls/net_sockets.h>
#include <mbedtls/x509_crt.h>
#include <mbedtls/error.h>
#include <stdio.h>
#include <string.h>
#include <stdlib.h>
extern uint32_t board_monotonic_ms(void);
extern bool board_rtc_valid(void);
extern bool board_secure_random(uint8_t*,size_t);
extern void board_delay_ms(uint32_t);
/* Returns an already-connected nonblocking lwIP socket, with bounded DNS/connect. */
extern int board_tcp_connect_with_timeout(const char* host,const char* port,uint32_t timeout_ms);
extern const char* board_api_hostname(void);
extern const char* board_device_token(void);
extern const char* board_root_ca_pem(void);
static int rng(void* context,unsigned char* bytes,size_t count){(void)context;return board_secure_random(bytes,count)?0:MBEDTLS_ERR_SSL_INTERNAL_ERROR;}
static bool pending(int code){return code==MBEDTLS_ERR_SSL_WANT_READ||code==MBEDTLS_ERR_SSL_WANT_WRITE;}
static bool before(uint32_t deadline){return (int32_t)(board_monotonic_ms()-deadline)<0;}
static bool safe_header(const char* s){return s&&strlen(s)<256&&!strchr(s,'\r')&&!strchr(s,'\n');}
/* Decode a bounded HTTP body in place. Supports Content-Length/connection-close and chunked.
 * Keep this parser behind a valid TLS connection; reject oversized or malformed bodies.
 */
static int decode_http(char* wire,size_t length,char* out,size_t capacity){
 char* split=strstr(wire,"\r\n\r\n");int status=0;size_t body_size;
 if(!split||sscanf(wire,"HTTP/%*u.%*u %d",&status)!=1)return 0;
 *split=0;split+=4;body_size=length-(size_t)(split-wire);
 if(!strstr(wire,"application/json"))return 0;
 if(strstr(wire,"Transfer-Encoding: chunked")||strstr(wire,"transfer-encoding: chunked")){
  size_t written=0;char* cursor=split;char* limit=split+body_size;
  while(cursor<limit){char* end;unsigned long n=strtoul(cursor,&end,16);if(end==cursor||strncmp(end,"\r\n",2)!=0)return 0;cursor=end+2;if(n==0){out[written]=0;return status;}if(n>capacity-written-1||(size_t)(limit-cursor)<n+2||cursor[n]!='\r'||cursor[n+1]!='\n')return 0;memmove(out+written,cursor,n);written+=n;cursor+=n+2;}
  return 0;
 }
 if(body_size>=capacity)return 0;memmove(out,split,body_size);out[body_size]=0;return status;
}
int board_https(const char* route,const char* body,char* response,size_t capacity){
 mbedtls_ssl_context ssl;mbedtls_ssl_config config;mbedtls_x509_crt ca;mbedtls_net_context net;
 /* Static: this function must run on ONE network task. */
 static char wire[FLOW_RESPONSE_BYTES+4096];char header[768];const char* host=board_api_hostname();const char* token=board_device_token();const char* pem=board_root_ca_pem();int rc=0,result=0,n;size_t read_bytes=0,sent=0;uint32_t deadline;
 if(!board_rtc_valid()||!safe_header(host)||!safe_header(token)||!pem||strncmp(token,"mf_",3))return 0;
 if(strcmp(route,"/dashboard")&&strcmp(route,"/actions")&&strcmp(route,"/weather"))return 0;
 mbedtls_ssl_init(&ssl);mbedtls_ssl_config_init(&config);mbedtls_x509_crt_init(&ca);mbedtls_net_init(&net);
 if(mbedtls_x509_crt_parse(&ca,(const unsigned char*)pem,strlen(pem)+1)!=0)goto cleanup;
 if(mbedtls_ssl_config_defaults(&config,MBEDTLS_SSL_IS_CLIENT,MBEDTLS_SSL_TRANSPORT_STREAM,MBEDTLS_SSL_PRESET_DEFAULT)!=0)goto cleanup;
 mbedtls_ssl_conf_min_version(&config,MBEDTLS_SSL_MAJOR_VERSION_3,MBEDTLS_SSL_MINOR_VERSION_3);
 mbedtls_ssl_conf_authmode(&config,MBEDTLS_SSL_VERIFY_REQUIRED);mbedtls_ssl_conf_ca_chain(&config,&ca,NULL);mbedtls_ssl_conf_rng(&config,rng,NULL);
 if(mbedtls_ssl_setup(&ssl,&config)!=0||mbedtls_ssl_set_hostname(&ssl,host)!=0)goto cleanup;
 net.fd=board_tcp_connect_with_timeout(host,"443",8000);if(net.fd<0)goto cleanup;
 mbedtls_ssl_set_bio(&ssl,&net,mbedtls_net_send,mbedtls_net_recv,NULL);deadline=board_monotonic_ms()+12000;
 do{rc=mbedtls_ssl_handshake(&ssl);if(pending(rc))board_delay_ms(1);}while(pending(rc)&&before(deadline));
 if(rc!=0||mbedtls_ssl_get_verify_result(&ssl)!=0)goto cleanup;
 n=snprintf(header,sizeof(header),"%s /functions/v1/device%s HTTP/1.1\r\nHost: %s\r\nAuthorization: Bearer %s\r\nAccept: application/json\r\nAccept-Encoding: identity\r\nContent-Type: application/json\r\nConnection: close\r\nContent-Length: %lu\r\n\r\n",body?"POST":"GET",route,host,token,(unsigned long)(body?strlen(body):0));
 if(n<=0||n>=(int)sizeof(header))goto cleanup;deadline=board_monotonic_ms()+8000;
 while(sent<(size_t)n&&before(deadline)){rc=mbedtls_ssl_write(&ssl,(unsigned char*)header+sent,(size_t)n-sent);if(rc>0)sent+=(size_t)rc;else if(pending(rc))board_delay_ms(1);else goto cleanup;}if(sent!=(size_t)n)goto cleanup;
 sent=0;while(body&&sent<strlen(body)&&before(deadline)){rc=mbedtls_ssl_write(&ssl,(const unsigned char*)body+sent,strlen(body)-sent);if(rc>0)sent+=(size_t)rc;else if(pending(rc))board_delay_ms(1);else goto cleanup;}if(body&&sent!=strlen(body))goto cleanup;
 deadline=board_monotonic_ms()+8000;
 while(before(deadline)){rc=mbedtls_ssl_read(&ssl,(unsigned char*)wire+read_bytes,sizeof(wire)-read_bytes-1);if(rc>0){read_bytes+=(size_t)rc;if(read_bytes>=sizeof(wire)-1)goto cleanup;}else if(rc==0||rc==MBEDTLS_ERR_SSL_PEER_CLOSE_NOTIFY){wire[read_bytes]=0;result=decode_http(wire,read_bytes,response,capacity);goto cleanup;}else if(pending(rc))board_delay_ms(1);else goto cleanup;}
cleanup: mbedtls_net_free(&net);mbedtls_x509_crt_free(&ca);mbedtls_ssl_free(&ssl);mbedtls_ssl_config_free(&config);return result;
}
