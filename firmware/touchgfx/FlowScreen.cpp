#include "FlowScreen.hpp"
namespace maribor {
FlowScreen::FlowScreen(Actions& action,touchgfx::TypedText body,touchgfx::TypedText small){
 background.setPosition(0,0,480,272);background.setColor(touchgfx::Color::getColorFromRGB(248,248,243));add(background);
 header.init(0,0,420,40,body);header.setTouchable(false);header.label("Flow");add(header);
 next.init(420,0,60,40,small);next.index=99;next.actions=&action;next.label("Suite");add(next);
 for(unsigned i=0;i<3;i++){rows[i].init(10,48+static_cast<int>(i)*56,460,48,body);rows[i].index=i;rows[i].actions=&action;add(rows[i]);}
 const char* labels[]={"Accueil","Routines","Repas","Courses","Taches","Famille"};
 for(unsigned i=0;i<6;i++){tabs[i].init(static_cast<int>(i)*80,228,80,44,small);tabs[i].label(labels[i]);tabs[i].index=i;tabs[i].isTab=true;tabs[i].actions=&action;add(tabs[i]);}
}
void FlowScreen::display(flow_screen screen,const char* status,const char* a,const char* b,const char* c){
 header.label(status);rows[0].label(a);rows[1].label(b);rows[2].label(c);
 for(unsigned i=0;i<6;i++){tabs[i].box.setColor(i==static_cast<unsigned>(screen)?touchgfx::Color::getColorFromRGB(201,219,190):touchgfx::Color::getColorFromRGB(231,238,226));tabs[i].invalidate();}
}
}
