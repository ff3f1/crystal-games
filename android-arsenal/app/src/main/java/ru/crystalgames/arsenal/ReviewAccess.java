package ru.crystalgames.arsenal;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;

/** Expiring, offline credential verifier for the isolated RuStore payment sandbox. */
final class ReviewAccess {
 static final String LOGIN="rustore097";
 private static final String PASSWORD_SHA256="7f9c2cc126b1576bf832c9903139584313b81686720e085b81d74d0db97783ca";
 static final long DEADLINE_MS=1800230400000L;
 static final long SESSION_MS=12*60*60*1000L;
 static final long MIN_CLOCK_MS=1796083200000L; // 2026-12-01 UTC
 private ReviewAccess(){}
 static boolean available(long now){return now>=MIN_CLOCK_MS&&now<DEADLINE_MS;}
 static long authorize(String login,String password,long now){
  if(!available(now)||!LOGIN.equals(login)||!matches(PASSWORD_SHA256,password))return 0;
  return Math.min(DEADLINE_MS,now+SESSION_MS);
 }
 static boolean sessionValid(long until,long now){
  return available(now)&&until>now&&until<=DEADLINE_MS&&until-now<=SESSION_MS;
 }
 static boolean matches(String hex,String password){
  if(hex==null||!hex.matches("[0-9a-f]{64}")||password==null||!password.matches("[A-Za-z0-9_-]{32}"))return false;
  byte[] expected=new byte[32];
  for(int i=0;i<32;i++)expected[i]=(byte)Integer.parseInt(hex.substring(i*2,i*2+2),16);
  try{return MessageDigest.isEqual(expected,MessageDigest.getInstance("SHA-256").digest(password.getBytes(StandardCharsets.US_ASCII)));}
  catch(NoSuchAlgorithmException e){return false;}
 }
}
