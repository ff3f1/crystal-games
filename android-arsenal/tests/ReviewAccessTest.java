package ru.crystalgames.arsenal;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
public class ReviewAccessTest {
 private static void check(boolean value){if(!value)throw new AssertionError();}
 public static void main(String[] args) throws Exception {
  String synthetic="abcdefghijklmnopqrstuvwxyz123456";
  byte[] hash=MessageDigest.getInstance("SHA-256").digest(synthetic.getBytes(StandardCharsets.US_ASCII));
  StringBuilder hex=new StringBuilder();for(byte b:hash)hex.append(String.format("%02x",b&255));
  check(ReviewAccess.matches(hex.toString(),synthetic));
  check(!ReviewAccess.matches(hex.toString(),synthetic.substring(0,31)+"7"));
  check(!ReviewAccess.matches(hex.toString(),synthetic+" "));
  check(!ReviewAccess.matches(hex.toString(),null));
  check(!ReviewAccess.matches("not a hash",synthetic));
  long now=ReviewAccess.MIN_CLOCK_MS+1000;
  check(!ReviewAccess.available(ReviewAccess.MIN_CLOCK_MS-1));
  check(ReviewAccess.available(now));
  check(!ReviewAccess.available(ReviewAccess.DEADLINE_MS));
  check(ReviewAccess.sessionValid(now+3600000,now));
  check(!ReviewAccess.sessionValid(now+ReviewAccess.SESSION_MS+1,now));
  check(!ReviewAccess.sessionValid(now,now));
  check(!ReviewAccess.sessionValid(ReviewAccess.DEADLINE_MS+1,ReviewAccess.DEADLINE_MS-1));
  check(ReviewAccess.authorize("wrong-user",synthetic,now)==0);
  check(ReviewAccess.authorize(ReviewAccess.LOGIN,synthetic,now)==0);
  if(args.length==1){
   String actual=java.nio.file.Files.readString(java.nio.file.Path.of(args[0])).trim();
   check(ReviewAccess.authorize(ReviewAccess.LOGIN,actual,now)==now+ReviewAccess.SESSION_MS);
   check(ReviewAccess.authorize(ReviewAccess.LOGIN,actual,ReviewAccess.DEADLINE_MS-2000)==ReviewAccess.DEADLINE_MS);
   check(ReviewAccess.authorize(ReviewAccess.LOGIN,actual,ReviewAccess.DEADLINE_MS)==0);
  }
  System.out.println("ReviewAccess: password validation, isolated session bounds and expiration OK");
 }
}
