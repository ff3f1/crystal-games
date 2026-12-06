package ru.crystalgames.arsenal;
final class ProCheckoutTest {
 static final String U="https://auth.robokassa.ru/Merchant/Index.aspx?MerchantLogin=arsenal-rybaka&OutSum=399.00&InvId=4&Shp_mode=test&SignatureValue="+"a".repeat(64)+"&Description=Arsenal+PRO&IsTest=1";
 static void eq(int expected,int actual){if(expected!=actual)throw new AssertionError(expected+" vs "+actual);}
 public static void main(String[] args){
   if(!ProCheckout.canOrder(true,true) || ProCheckout.canOrder(true,false) ||
      ProCheckout.canOrder("true",true) || ProCheckout.canOrder(true,"true") ||
      ProCheckout.canOrder(true,null) || ProCheckout.canOrder(null,true) ||
      ProCheckout.canOrder(true,1)) throw new AssertionError("Live checkout must fail closed");

  eq(39900,ProCheckout.validate(U,"test","4",39900));
  eq(39900,ProCheckout.validate(U,"test","4",0));
  eq(19900,ProCheckout.validate(U.replace("399.00","199.00"),"test","4",19900));
  eq(0,ProCheckout.validate(U,"test","5",39900));
  eq(0,ProCheckout.validate(U,"test","4",19900));
  eq(0,ProCheckout.validate(U.replace("399.00","399.001"),"test","4",0));
  eq(0,ProCheckout.validate(U.replace("&IsTest=1",""),"test","4",0));
  eq(0,ProCheckout.validate(U+"&istest=0","test","4",0));
  eq(0,ProCheckout.validate(U+"&Out%53um=1","test","4",0));
  eq(0,ProCheckout.validate(U.replace("robokassa.ru","robokassa.ru.other.invalid"),"test","4",0));
  eq(0,ProCheckout.validate(U.replace("robokassa.ru","robokassa.ru:444"),"test","4",0));
  eq(0,ProCheckout.validate(U.replace("auth.","auth.robokassa.ru@auth."),"test","4",0));
  eq(0,ProCheckout.validate(U+"#fragment","test","4",0));
  eq(0,ProCheckout.validate(U.replace("arsenal-rybaka","other"),"test","4",0));
  eq(0,ProCheckout.validate(U.replace("a".repeat(64),"f"),"test","4",0));
  eq(0,ProCheckout.validate(U.replace("Shp_mode=test","Shp_mode=live"),"live","4",0));
  eq(39900,ProCheckout.validate(U.replace("Shp_mode=test","Shp_mode=live").replace("&IsTest=1",""),"live","4",0));
  System.out.println("ProCheckout: 17 PASS (sandbox vs live, price, invoice, URI and duplicate parameters)");
 }
}
