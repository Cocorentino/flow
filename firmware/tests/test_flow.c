#include "flow_client.h"
#include <assert.h>
#include <stdio.h>
#include <string.h>
static flow_journal saved;static bool fail_write;static unsigned seed=1;static int assertions;
#define CHECK(x) do{assert(x);assertions++;}while(0)
static bool store(const flow_journal* j,void* u){(void)u;if(fail_write)return false;saved=*j;return true;}
static bool random_data(uint8_t* b,size_t n,void* u){size_t i;(void)u;for(i=0;i<n;i++)b[i]=(uint8_t)(seed++);return true;}
int main(void){flow_client c,reboot;flow_hooks hooks={store,random_data,NULL,NULL};flow_command first;flow_journal corrupt;int i;
 flow_init(&c,hooks);CHECK(flow_next(&c,0)==NULL);CHECK(flow_enqueue_task(&c,"Ranger \"cuisine\"")==FLOW_OK);CHECK(c.journal.count==1);first=*flow_next(&c,0);CHECK(strstr(first.json,"\\\"cuisine\\\"")!=NULL);CHECK(first.uuid[14]=='4');CHECK(first.uuid[19]=='8'||first.uuid[19]=='9'||first.uuid[19]=='a'||first.uuid[19]=='b');
 CHECK(flow_response(&c,0,100)==FLOW_NETWORK_ERROR);CHECK(flow_next(&c,1099)==NULL);CHECK(flow_next(&c,1100)!=NULL);CHECK(strcmp(flow_next(&c,1100)->uuid,first.uuid)==0);
 flow_init(&reboot,hooks);CHECK(flow_restore(&reboot,&saved)==FLOW_OK);CHECK(strcmp(flow_next(&reboot,0)->uuid,first.uuid)==0);
 fail_write=true;CHECK(flow_response(&reboot,200,0)==FLOW_STORAGE_ERROR);CHECK(reboot.journal.count==1);fail_write=false;CHECK(flow_response(&reboot,200,0)==FLOW_OK);CHECK(reboot.journal.count==0);
 CHECK(flow_enqueue_set(&c,"routine.set","starter-habit-0",1,0,"2026-11-06",true)==FLOW_OK);CHECK(flow_response(&c,409,2000)==FLOW_CONFLICT);CHECK(flow_next(&c,99999)==NULL);CHECK(flow_discard_conflict(&c)==FLOW_OK);CHECK(c.journal.count==1);CHECK(flow_response(&c,403,2000)==FLOW_AUTH_REQUIRED);CHECK(flow_next(&c,99999)==NULL);flow_credentials_changed(&c);CHECK(flow_next(&c,0)!=NULL);
 CHECK(flow_enqueue_task(&c,"")==FLOW_INVALID);CHECK(flow_enqueue_task(&c,"bad\ninput")==FLOW_INVALID);CHECK(flow_enqueue_set(&c,"health.read","id",1,0,"2026-11-06",true)==FLOW_INVALID);CHECK(flow_enqueue_set(&c,"routine.set","id",1,0,"broken",true)==FLOW_INVALID);CHECK(flow_enqueue_set(&c,"shopping.set","bad\"id",1,0,NULL,true)==FLOW_INVALID);
 corrupt=saved;corrupt.count=17;CHECK(flow_restore(&reboot,&corrupt)==FLOW_INVALID);corrupt=saved;corrupt.commands[0].json[0]='x';CHECK(flow_restore(&reboot,&corrupt)==FLOW_INVALID);
 flow_init(&c,hooks);for(i=0;i<FLOW_QUEUE_CAPACITY;i++)CHECK(flow_enqueue_task(&c,"Test")==FLOW_OK);CHECK(flow_enqueue_task(&c,"Overflow")==FLOW_FULL);CHECK(c.journal.count==FLOW_QUEUE_CAPACITY);
 flow_init(&c,hooks);fail_write=true;CHECK(flow_enqueue_task(&c,"Must not be lost")==FLOW_STORAGE_ERROR);CHECK(c.journal.count==0);fail_write=false;
 CHECK(flow_enqueue_task(&c,"Long uptime")==FLOW_OK);CHECK(flow_next(&c,0xf0000000u)!=NULL);CHECK(flow_response(&c,0,0xfffffe0bu)==FLOW_NETWORK_ERROR);CHECK(flow_next(&c,498)==NULL);CHECK(flow_next(&c,499)!=NULL);
 printf("Firmware portable : %d assertions reussies.\n",assertions);return 0;
}
