package ru.crystalgames.arsenal;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.util.Base64;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.text.InputType;
import android.widget.Toast;
import org.json.JSONObject;
import java.net.URL;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.util.concurrent.Executors;
import java.util.concurrent.ExecutorService;
import javax.net.ssl.HttpsURLConnection;

final class ProController {
 private final Activity activity;
 private final SharedPreferences prefs;
 private final Runnable changed;
 private final ExecutorService worker=Executors.newSingleThreadExecutor();
 private final String mode;
 private final boolean reviewSandbox;
 private final SharedPreferences reviewPrefs;
 private volatile ProController reviewController;
 private volatile long reviewUntil;
 private final android.os.Handler reviewTimer=new android.os.Handler(android.os.Looper.getMainLooper());
 private final Runnable expiryCheck=this::scheduleReviewExpiry;
 private volatile boolean active=false,closed=false;
 private boolean busy=false;
 private volatile int quotedPrice=0;
 private volatile boolean promoWaiting=false;
 private static final String UNAVAILABLE="Покупка пока недоступна. Каталог работает как обычно.";
 String priceLabel(){ProController c=currentReview();if(c!=null)return c.priceLabel();return quotedPrice==19900?"199 ₽":quotedPrice==39900?"399 ₽":promoWaiting?"Акционные места забронированы":"Цена при оформлении";}
 ProController(Activity a,Runnable onChange){this(a,onChange,false);}
 private ProController(Activity a,Runnable onChange,boolean review){
  activity=a;changed=onChange;reviewSandbox=review;
  mode=BuildConfig.DEBUG||review?"test":"live";
  prefs=a.getSharedPreferences(review?"arsenal_pro_rustore_review_097":"arsenal_pro_"+mode,Context.MODE_PRIVATE);
  reviewPrefs=review?null:a.getSharedPreferences("arsenal_rustore_review_session_097",Context.MODE_PRIVATE);
  active=prefs.getBoolean("verified_paid",false)&&valid(prefs.getString("code",""));
  if(reviewSupported()){
   reviewUntil=reviewPrefs.getLong("until",0);
   if(reviewSession()){reviewController=new ProController(a,onChange,true);scheduleReviewExpiry();}
  }
 }
 private boolean reviewSupported(){return !reviewSandbox&&!BuildConfig.DEBUG&&configured();}
 boolean reviewAvailable(){return reviewSupported()&&ReviewAccess.available(System.currentTimeMillis());}
 boolean reviewSession(){return reviewSupported()&&ReviewAccess.sessionValid(reviewUntil,System.currentTimeMillis());}
 private ProController currentReview(){return reviewSession()?reviewController:null;}
 boolean isActive(){ProController c=currentReview();return c==null?active:c.active;}
 private void scheduleReviewExpiry(){
  reviewTimer.removeCallbacks(expiryCheck);
  if(reviewSession())reviewTimer.postDelayed(expiryCheck,Math.min(60000,Math.max(1,reviewUntil-System.currentTimeMillis())));
  else if(reviewController!=null)endReview();
 }
 private void endReview(){
  reviewTimer.removeCallbacks(expiryCheck);
  reviewUntil=0;
  if(reviewPrefs!=null)reviewPrefs.edit().remove("until").apply();
  ProController old=reviewController;reviewController=null;
  if(old!=null){old.destroy();old.prefs.edit().clear().apply();}
  changed.run();
 }
 void openReview(){
  if(!reviewAvailable()||closed){say("Доступ для проверки недоступен");return;}
  if(reviewSession()){
   new AlertDialog.Builder(activity).setTitle("Проверка RuStore")
    .setMessage("Тестовая оплата и лицензия изолированы от реальных покупок. Не вводите данные настоящей карты.")
    .setPositiveButton("Открыть тест PRO",(d,w)->open()).setNegativeButton("Закрыть",null)
    .setNeutralButton("Завершить проверку",(d,w)->endReview()).show();return;
  }
  LinearLayout fields=new LinearLayout(activity);fields.setOrientation(LinearLayout.VERTICAL);
  int pad=(int)(24*activity.getResources().getDisplayMetrics().density);fields.setPadding(pad,0,pad,0);
  EditText login=new EditText(activity);login.setSingleLine(true);login.setHint("Тестовый логин");
  login.setInputType(InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS);
  EditText pass=new EditText(activity);pass.setSingleLine(true);pass.setHint("Тестовый пароль");
  pass.setInputType(InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_VARIATION_PASSWORD);
  login.setImportantForAutofill(android.view.View.IMPORTANT_FOR_AUTOFILL_NO);
  pass.setImportantForAutofill(android.view.View.IMPORTANT_FOR_AUTOFILL_NO);
  login.setSaveEnabled(false);pass.setSaveEnabled(false);
  fields.addView(login);fields.addView(pass);
  AlertDialog d=new AlertDialog.Builder(activity).setTitle("Доступ для модераторов RuStore")
   .setMessage("Укажите отдельные тестовые данные. В этом режиме реальные деньги не списываются.")
   .setView(fields).setPositiveButton("Войти",null).setNegativeButton("Отмена",null).create();
  d.show();
  d.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(v->{
   long until=ReviewAccess.authorize(login.getText().toString().trim(),pass.getText().toString().trim(),System.currentTimeMillis());
   pass.setText("");
   if(until==0){pass.setError("Проверьте тестовый логин и пароль");return;}
   // Always begin a fresh review session. A pending or finished paid purchase is never changed.
   if(reviewController!=null)endReview();
   activity.getSharedPreferences("arsenal_pro_rustore_review_097",Context.MODE_PRIVATE).edit().clear().commit();
   if(!reviewPrefs.edit().putLong("until",until).commit()){say("Не удалось сохранить тестовый вход");return;}
   reviewController=new ProController(activity,changed,true);reviewUntil=until;
   d.dismiss();scheduleReviewExpiry();changed.run();open();
  });
 }
 boolean configured(){return BuildConfig.LICENSE_BASE_URL.startsWith("https://");}
 private boolean valid(String s){return s!=null&&s.matches("[A-Za-z0-9_-]{43}");}
 private String code(){return prefs.getString("code","");}
 private String newCode(){byte[] b=new byte[32];new SecureRandom().nextBytes(b);return Base64.encodeToString(b,Base64.URL_SAFE|Base64.NO_WRAP|Base64.NO_PADDING);}
 private void say(String s){Toast.makeText(activity,s,Toast.LENGTH_LONG).show();}
 private void copy(String key){
  ClipboardManager cm=(ClipboardManager)activity.getSystemService(Context.CLIPBOARD_SERVICE);
  ClipData clip=ClipData.newPlainText("Код восстановления PRO",key);
  if(android.os.Build.VERSION.SDK_INT>=33){android.os.PersistableBundle extras=new android.os.PersistableBundle();extras.putBoolean("android.content.extra.IS_SENSITIVE",true);clip.getDescription().setExtras(extras);}
  cm.setPrimaryClip(clip);say("Код скопирован. Сохраните его в надёжном месте.");
 }
 void open(){
  ProController c=currentReview();if(c!=null){c.open();return;}
  if(!configured()){new AlertDialog.Builder(activity).setTitle("Арсенал PRO").setMessage(UNAVAILABLE).setPositiveButton("Закрыть",null).show();return;}
  AlertDialog.Builder dialog=new AlertDialog.Builder(activity).setTitle(active?"PRO активирован":"Арсенал PRO — "+priceLabel())
   .setMessage(("test".equals(mode)?"ТЕСТОВЫЙ РЕЖИМ — деньги не списываются.\n\n":"")+ (active?"Реклама отключена. До 5 фото на карточку. Тема меняется в настройках. Сохраните код восстановления для нового телефона.":"Один платёж, без подписки. Без рекламы, до 5 фото на карточку и выбор темы. Для восстановления используется личный код покупки."))
   .setPositiveButton(active?"Код восстановления":"Купить PRO",(d,w)->{if(active)showCode(code());else purchase();})
   .setNegativeButton(active?"Закрыть":"Проверить оплату",active?null:(d,w)->check(true));
  if(!active)dialog.setNeutralButton("Восстановить",(d,w)->restore());
  dialog.show();
 }
 private void purchase(){
  if(busy){say("Запрос уже выполняется");return;}
  String k=code();
  if(!valid(k)){k=newCode();if(!prefs.edit().putString("code",k).putBoolean("verified_paid",false).commit()){say("Не удалось сохранить код покупки");return;}}
  request("/order",k,false,true);
 }
 private void showCode(String k){
  if(!valid(k)){say("Код пока отсутствует");return;}
  AlertDialog.Builder d=new AlertDialog.Builder(activity).setTitle("Код восстановления")
   .setMessage(k+"\n\nСохраните код. Он подтверждает право восстановления PRO; не передавайте его другим.");
  d.setPositiveButton("Копировать",(x,y)->copy(k));
  d.setNegativeButton("Закрыть",null).show();
 }
 private void restore(){
  EditText input=new EditText(activity);input.setSingleLine(true);input.setHint("Код восстановления");
  new AlertDialog.Builder(activity).setTitle("Восстановить покупку").setView(input)
   .setPositiveButton("Восстановить",(d,w)->{String k=input.getText().toString().trim();if(!valid(k)){say("Некорректный код");return;}request("/status",k,true,true);})
   .setNegativeButton("Отмена",null).show();
 }
 void refresh(){ProController c=currentReview();if(c!=null){c.refresh();return;}if(reviewController!=null)endReview();if(configured()&&valid(code())&&!busy)check(false);}
 private void check(boolean notify){
  if(!valid(code())){if(notify)say("Сначала начните покупку или введите код восстановления");return;}
  request("/status",code(),false,notify);
 }
 private void request(String endpoint,String k,boolean restore,boolean notify){
  if(!configured()||closed)return;
  if(busy){if(notify)say("Проверка уже идёт. Повторите через несколько секунд.");return;}
  busy=true;
  worker.execute(()->{
   JSONObject result=null;
   boolean unavailable=false;
   HttpsURLConnection c=null;
   try{
    if("/order".equals(endpoint)&&"live".equals(mode)&&!liveOrdersAllowed()){unavailable=true;throw new IOException("closed");}
    URL url=new URL(BuildConfig.LICENSE_BASE_URL+endpoint+".php");
    c=(HttpsURLConnection)url.openConnection();c.setInstanceFollowRedirects(false);c.setConnectTimeout(10000);c.setReadTimeout(10000);
    c.setRequestMethod("POST");c.setDoOutput(true);c.setRequestProperty("Content-Type","application/json");c.setRequestProperty("Cache-Control","no-store");
    byte[] body=new JSONObject().put("code",k).put("mode",mode).toString().getBytes(StandardCharsets.UTF_8);
    try(OutputStream out=c.getOutputStream()){out.write(body);}
    if(c.getResponseCode()!=200)throw new IOException("HTTP");
    ByteArrayOutputStream bytes=new ByteArrayOutputStream();
    try(InputStream in=c.getInputStream()){byte[] b=new byte[4096];int n;while((n=in.read(b))!=-1){bytes.write(b,0,n);if(bytes.size()>32768)throw new IOException("size");}}
    result=new JSONObject(new String(bytes.toByteArray(),StandardCharsets.UTF_8));
    if(!mode.equals(result.optString("mode")))result=null;
   }catch(Exception ignored){}finally{if(c!=null)c.disconnect();}
   final JSONObject data=result;
   final boolean orderClosed=unavailable;
   activity.runOnUiThread(()->{
    busy=false;if(closed||activity.isFinishing()||activity.isDestroyed())return;
    if(data==null){if(notify)say(orderClosed?UNAVAILABLE:"Сервис оплаты недоступен. Попробуйте позже.");return;}
    int quote=data.optInt("price_cents",0);quotedPrice=(quote==19900||quote==39900)?quote:0;promoWaiting=data.optBoolean("promo_waiting",false);
    String state=data.optString("state");
    if("paid".equals(state)&&data.optString("invoice").matches("[1-9][0-9]{0,15}")){
     boolean saved=prefs.edit().putString("code",k).putBoolean("verified_paid",true).commit();
     if(!saved){say("Не удалось сохранить лицензию");return;}
     boolean newlyActive=!active;active=true;if(newlyActive)changed.run();
     if(newlyActive&&!restore&&activity.hasWindowFocus())new AlertDialog.Builder(activity).setTitle("PRO активирован").setMessage("Реклама отключена. Сохраните код, чтобы восстановить PRO на другом телефоне.").setPositiveButton("Сохранить код",(d,w)->showCode(k)).setNegativeButton("Позже",null).show();
     else if(notify)say("PRO активирован. Реклама отключена.");return;
    }
    if("refunded".equals(state)&&k.equals(code())){
     if(!prefs.edit().remove("code").putBoolean("verified_paid",false).commit()){if(notify)say("Не удалось обновить лицензию");return;}
     active=false;changed.run();if(notify)say("Лицензия возвращена. Можно оформить новую покупку.");return;
    }
    if(restore){say("Оплаченная лицензия по этому коду не найдена");return;}
    if(promoWaiting){if(notify)say("Акционные места временно заняты. Попробуйте позже. Деньги не списаны.");changed.run();return;}
    if("/order".equals(endpoint)&&"pending".equals(state)){
     String checkout=data.optString("checkout");
     final int price=ProCheckout.validate(checkout,mode,data.optString("invoice"),quotedPrice);
     if(price==0){say("Не удалось подтвердить адрес или стоимость заказа");return;}
     Uri u=Uri.parse(checkout);
     String test="test".equals(mode)?"ТЕСТОВЫЙ РЕЖИМ. Не вводите данные настоящей карты.\n\n":"";
     new AlertDialog.Builder(activity).setTitle("Подтверждение покупки").setMessage(test+"PRO — "+(price/100)+" ₽. Разовый платёж. "+(price==19900?"Акционная цена закреплена за этим счётом.":"Без подписки.")).setPositiveButton("Перейти к оплате",(d,w)->{try{activity.startActivity(new Intent(Intent.ACTION_VIEW,u));}catch(Exception e){say("Не удалось открыть страницу оплаты");}}).setNegativeButton("Отмена",null).show();
    }else if(notify)say("Подтверждение оплаты пока не получено.");
   });
  });
 }
 private boolean liveOrdersAllowed(){
  HttpsURLConnection h=null;
  try{
   h=(HttpsURLConnection)new URL(BuildConfig.LICENSE_BASE_URL+"/health.php").openConnection();
   h.setInstanceFollowRedirects(false);h.setUseCaches(false);h.setConnectTimeout(5000);h.setReadTimeout(5000);
   h.setRequestProperty("Cache-Control","no-cache, no-store");
   if(h.getResponseCode()!=200)return false;
   try(InputStream in=h.getInputStream()){
    ByteArrayOutputStream data=new ByteArrayOutputStream();byte[] b=new byte[512];int n;
    while((n=in.read(b))!=-1){data.write(b,0,n);if(data.size()>4096)return false;}
    JSONObject config=new JSONObject(new String(data.toByteArray(),StandardCharsets.UTF_8));
    return ProCheckout.canOrder(config.opt("ok"),config.opt("live_enabled"));
   }
  }catch(Exception e){return false;}finally{if(h!=null)h.disconnect();}
 }
 void destroy(){closed=true;reviewTimer.removeCallbacks(expiryCheck);ProController c=reviewController;if(c!=null)c.destroy();worker.shutdownNow();}
}
