package ru.crystalgames.arsenal;

import java.math.BigDecimal;
import java.net.URI;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Map;

/** Client guard: this never verifies payment; only a verified server status may grant PRO. */
final class ProCheckout {
 private ProCheckout(){}
 static boolean canOrder(Object ok,Object enabled){return Boolean.TRUE.equals(ok)&&Boolean.TRUE.equals(enabled);}
 static int validate(String checkout,String mode,String invoice,int quotedPrice){
  try{
   if(checkout==null||checkout.length()>8192||invoice==null||!invoice.matches("[1-9][0-9]{0,15}")||
      !("test".equals(mode)||"live".equals(mode)))return 0;
   URI u=new URI(checkout);
   if(!"https".equals(u.getScheme())||!"auth.robokassa.ru".equals(u.getRawAuthority())||
      !"/Merchant/Index.aspx".equals(u.getRawPath())||u.getRawFragment()!=null||
      u.getRawQuery()==null)return 0;
   Map<String,String> params=new HashMap<>();
   for(String part:u.getRawQuery().split("&",-1)){
    int eq=part.indexOf('=');
    if(eq<1)return 0;
    String key=URLDecoder.decode(part.substring(0,eq),StandardCharsets.UTF_8.name()).toLowerCase(java.util.Locale.ROOT);
    String value=URLDecoder.decode(part.substring(eq+1),StandardCharsets.UTF_8.name());
    if(params.putIfAbsent(key,value)!=null)return 0;
   }
   if(!"arsenal-rybaka".equals(params.get("merchantlogin"))||!invoice.equals(params.get("invid"))||
      !mode.equals(params.get("shp_mode"))||!params.getOrDefault("signaturevalue","").matches("[A-Fa-f0-9]{64}"))return 0;
   if("test".equals(mode)?!"1".equals(params.get("istest")):params.containsKey("istest"))return 0;
   String amount=params.getOrDefault("outsum","");
   if(!amount.matches("[0-9]{1,6}(\\.[0-9]{1,6})?"))return 0;
   int price=new BigDecimal(amount).movePointRight(2).intValueExact();
   if(price!=19900&&price!=39900||quotedPrice!=0&&price!=quotedPrice)return 0;
   return price;
  }catch(Exception invalid){return 0;}
 }
}
