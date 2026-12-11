#pragma once
#include <touchgfx/Screen.hpp>
#include <touchgfx/containers/Container.hpp>
#include <touchgfx/widgets/Box.hpp>
#include <touchgfx/widgets/TextAreaWithWildcard.hpp>
#include <touchgfx/TypedText.hpp>
#include <touchgfx/Color.hpp>
#include <touchgfx/events/ClickEvent.hpp>
#include "flow_client.h"
namespace maribor {
struct Actions { virtual ~Actions(){};virtual void tab(flow_screen)=0;virtual void row(unsigned)=0;virtual void nextPage()=0; };
class Tap : public touchgfx::Container {
 public:
  touchgfx::Box box;touchgfx::TextAreaWithOneWildcard text;touchgfx::Unicode::UnicodeChar buffer[85];
  Actions* actions=nullptr;unsigned index=0;bool isTab=false;
  Tap(){setTouchable(true);add(box);add(text);text.setWildcard(buffer);buffer[0]=0;}
  void init(int x,int y,int w,int h,touchgfx::TypedText font){setPosition(x,y,w,h);box.setPosition(0,0,w,h);box.setColor(touchgfx::Color::getColorFromRGB(231,238,226));text.setPosition(9,10,w-18,h-10);text.setTypedText(font);text.setColor(touchgfx::Color::getColorFromRGB(49,66,52));}
  void label(const char* value){touchgfx::Unicode::fromUTF8(reinterpret_cast<const uint8_t*>(value),buffer,84);buffer[84]=0;invalidate();}
  void handleClickEvent(const touchgfx::ClickEvent& e) override {if(e.getType()==touchgfx::ClickEvent::RELEASED&&actions){if(isTab)actions->tab(static_cast<flow_screen>(index));else if(index==99)actions->nextPage();else actions->row(index);}}
};
class FlowScreen : public touchgfx::Screen {
 public:
  FlowScreen(Actions&,touchgfx::TypedText bodyFont,touchgfx::TypedText smallFont);
  void display(flow_screen,const char* status,const char* line1,const char* line2,const char* line3);
 private:
  touchgfx::Box background;Tap header,rows[3],tabs[6],next;
};
}
