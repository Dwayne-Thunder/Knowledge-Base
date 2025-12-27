# Аутентификация_Digest.docx

---

АУТЕНТИФИКАЦИЯ DIGEST

В данной работе будет рассмотрен алгоритм Digest аутентификации, решающей некоторые проблемы, имеющиеся у HTTP Basic Authentication\. Например, эта схема не передаёт password по сети открытым текстом\. Официальное название схемы \- "Digest Access Authentication"\.

К преимуществам Digest можно отнести следующее:

- пароли не передаются открыто по сети,
- способность защиты от повторяющихся атак \(monitoring http nc value\),
- способность создать защиту \(monitoring nonce\),
- в определённый промежуток времени,
- от определённого client,
- от определённого request\.

Один сайт может одновременно использовать несколько систем защиты, например Basic и Digest\.

Работа алгоритма Digest аутентификации:

1. Первый запрос от User Agent к Http Server заголовок Authorization пустой — значит server должен возвратить запрос на аутентификацию\. Например, такой:
2. Ответ сервера:

HTTP/1\.1 401 Unauthorized

        WWW\-Authenticate: __Digest__

                 realm="testrealm@host\.com",

                 qop="auth",

                 nonce="dcd98b7102dd2f0e8b11d0f600bfb0c093",

                 opaque="5ccc069c403ebaf9f0171e9517f40e41",

                 algorithm=MD5,

                 stale=false

1. У пользователя всплывает модальное окно, предлагающее ввести username и password\. Происходит запрос пользователя для аутентификации:

GET \.\.\. \.\.\. HTTP/1\.1

        Authorization: Digest

                 username="Mufasa",

                 realm="testrealm@host\.com",

                 nonce="dcd98b7102dd2f0e8b11d0f600bfb0c093",

                 uri="/dir/index\.html",

                 qop=auth,

                 nc=00000001,

                 cnonce="0a4f113b",

                 response="6629fae49393a05397450978507c4ef1",

                 opaque="5ccc069c403ebaf9f0171e9517f40e41"

1. Последовательность обработки запроса пользователя

- Проверяем, существует ли заголовок Authorization
- Проверяем, является ли он Digest
- Отсекаем слово Digest
- Берём username \(в заголовке отсутствует password – по крайней мере его не видно\)
- проверяем базу данных с этим юзером, существует ли он – запоминаем его password из базы
- проверяем запрос по ролям против страниц с ролями\.

1. Проверка пароля пользователя

- создаем строку A1 вида

A1 = unq\(username\) : unq\(realm\) : passwd

- хешируем A1

HA1 = MD5\(A1\)

- создаем строку A2 вида

A2 = Http Method ":" digest\-uri

- хешируем A2

HA2 = MD5\(A2\)

- создаем строку GENRESPONSE вида

GENRESPONSE = HA1 ":" nonce ":" nc ":" cnonce ":" qop ":" HA2

- хешируем GENRESPONSE

HGENRESPONSE = MD5\(GENRESPONSE\)

1. Выдаём состояние ответа сервера 401 \(формируем WWW\-Authenticate по типу Digest\)

HTTP МОДУЛЬ AUTHDIGEST

Ниже представлен листинг кода HttpModule, который воплотит Digest аутентификацию\.

// наследует HttpModule

   public class AuthDigest : IHttpModule

   \{

      public AuthDigest\(\)  \{ \}

      public void Dispose\(\)  \{ \}

      public void Init\(HttpApplication application\)

      \{

         application\.AuthenticateRequest \+= new EventHandler\(this\.OnAuthenticateRequest\);

         application\.EndRequest \+= new EventHandler\(this\.OnEndRequest\);

      \}

      public void OnAuthenticateRequest\(object source, EventArgs eventArgs\)

      \{

         HttpApplication app = \(HttpApplication\) source;

         // достаём заголовок, проверяем его

         // get Authorization header; check if not empty

         string authorization = app\.Request\.Headers\["Authorization"\];

         if \(\(authorization == null\) || \(authorization\.Length == 0\)\)

         \{

            AccessDenied\(app\);

            return;

         \}

         // Digest не Digest?

         // is it digest scheme?

         authorization = authorization\.Trim\(\);

         if \(authorization\.IndexOf\("Digest", 0\) \!= 0\)

         \{

            AccessDenied\(app\);

            return;

         \}

         // записываем части заголовка в dictionary

         // get Header parts

         ListDictionary dictAuthHeaderContents = new ListDictionary\(\);

         dictAuthHeaderContents = getHeaderParts\(authorization\);

         // проверяем юзера против базы на основе ролей

         // если всё нормально \- запоминаем password

         // получаем группы юзера \- для экземпляра GenericPrincipal

         //

         // check against DATABASE \(by roles\)

         string username = \(string\)dictAuthHeaderContents\["username"\];

         string password = "";

         string\[\] groups;

         if \(\!AuthenticateAgentDigest\(app, username, out password, out groups\)\)

         \{

            AccessDenied\(app\);

            return;

         \}

         // check against DIGEST SCHEME

         string realm = ConfigurationSettings\.AppSettings\["HTTPDigest\.Components\.AuthDigest\_Realm"\];

         // a\)

         // A1 = unq\(username\-value\) ":" unq\(realm\-value\) ":" passwd

         string A1 = String\.Format\("\{0\}:\{1\}:\{2\}",

                                   \(string\)dictAuthHeaderContents\["username"\],

                                   realm,

                                   password\);

         // b\)

         // HA1 = MD5\(A1\)

         string HA1 = CvtHex\(A1\);

         // c\)

         // A2 = HTTP Method ":" digest\-uri\-value

         string A2 = String\.Format\("\{0\}:\{1\}",

                                   app\.Request\.HttpMethod,

                                   \(string\)dictAuthHeaderContents\["uri"\]\);

         // d\)

         // HA2 = MD5\(A2\)

         string HA2 = CvtHex\(A2\);

         // e\)

         // GENRESPONSE = HA1 ":" nonce ":" nc ":" cnonce ":" qop ":" HA2

         string GENRESPONSE;

         if \(dictAuthHeaderContents\["qop"\] \!= null\)

         \{

            GENRESPONSE = String\.Format\("\{0\}:\{1\}:\{2\}:\{3\}:\{4\}:\{5\}",

                                        HA1,

                                        \(string\)dictAuthHeaderContents\["nonce"\],

                                        \(string\)dictAuthHeaderContents\["nc"\],

                                        \(string\)dictAuthHeaderContents\["cnonce"\],

                                        \(string\)dictAuthHeaderContents\["qop"\],

                                        HA2\);

         \}

         else

         \{

            GENRESPONSE = String\.Format\("\{0\}:\{1\}:\{2\}",

                                        HA1,

                                        \(string\)dictAuthHeaderContents\["nonce"\],

                                        HA2\);

         \}

         string HGENRESPONSE = CvtHex\(GENRESPONSE\);

         // Проверяем nonce

         bool isNonceStale = \!IsValidNonce\(\(string\)dictAuthHeaderContents\["nonce"\]\);

         app\.Context\.Items\["staleNonce"\] = isNonceStale;

         // Сверяем HGENRESPONSE с response заголовка

         // Проверяем nonce

         // если всё ok \- создаём GenericPrincipal с группами юзера

         if \(\(\(string\)dictAuthHeaderContents\["response"\] == HGENRESPONSE\) && \(\!isNonceStale\)\)

         \{

            app\.Context\.User = new GenericPrincipal\(new GenericIdentity\(username, "HTTPDigest\.Components\.AuthDigest"\), groups\);

         \}

         else

         \{

            AccessDenied\(app\);

            return;

         \}

      \}

     public void OnEndRequest\(object source, EventArgs eventArgs\)

      \{

         HttpApplication app = \(HttpApplication\) source;

         if \(app\.Response\.StatusCode == 401\)

         \{

            // from config\.

            string lRealm     = ConfigurationSettings\.AppSettings\["HTTPDigest\.Components\.AuthDigest\_Realm"\];

            string lOpaque    = ConfigurationSettings\.AppSettings\["HTTPDigest\.Components\.AuthDigest\_Opaque"\];

            string lAlgorithm = ConfigurationSettings\.AppSettings\["HTTPDigest\.Components\.AuthDigest\_Algorithm"\];

            string lQop       = ConfigurationSettings\.AppSettings\["HTTPDigest\.Components\.AuthDigest\_Qop"\];

            // generate

            string lNonce = GenerateNonce\(\);

            bool isNonceStale = false;

            object staleObj = app\.Context\.Items\["staleNonce"\];

            if \(staleObj \!= null\)

               isNonceStale = \(bool\)staleObj;

            // Поднимаем модальное окно типа Digest

            // Для этого собираем заголовок WWW\-Authenticate

            // build authHeader string

            StringBuilder authHeader = new StringBuilder\("Digest"\);

            authHeader\.Append\(" realm=\\""\);

            authHeader\.Append\(lRealm\);

            authHeader\.Append\("\\""\);

            authHeader\.Append\(", nonce=\\""\);

            authHeader\.Append\(lNonce\);

            authHeader\.Append\("\\""\);

            authHeader\.Append\(", opaque=\\""\);

            authHeader\.Append\(lOpaque\);

            authHeader\.Append\("\\""\);

            authHeader\.Append\(", stale="\);

            authHeader\.Append\(isNonceStale ? "true" : "false"\);

            authHeader\.Append\(", algorithm=\\""\);

            authHeader\.Append\(lAlgorithm\);

            authHeader\.Append\("\\""\);

            authHeader\.Append\(", qop=\\""\);

            authHeader\.Append\(lQop\);

            authHeader\.Append\("\\""\);

            app\.Response\.AppendHeader\("WWW\-Authenticate", authHeader\.ToString\(\)\);

            // Задаём код состояния 401

            app\.Response\.StatusCode = 401;

         \}

      \}

      protected virtual string GenerateNonce\(\)

      \{

         // Создаём unique nonce \- самый облегчённый вариант

         // настоящее время \+ 3 минуты, закодированное base64

         // проверка на качество nonce тоже будет происходить по времени

         // Пример усиленного варианта \- использование ETag и ещё одного ключа, 

         // который знает server

         DateTime nonceTime = DateTime\.Now \+ TimeSpan\.FromMinutes\(3\);

         string expireStr = nonceTime\.ToString\("G"\);

         Encoding enc = new ASCIIEncoding\(\);

         byte\[\] expireBytes = enc\.GetBytes\(expireStr\);

         string nonce = Convert\.ToBase64String\(expireBytes\);

         // base64 приписывает знак равенства, запрещённый в заголовке

         // отсекаем его

         nonce = nonce\.TrimEnd\(new Char\[\] \{'='\}\);

         return nonce;

      \}

      protected virtual bool IsValidNonce\(string nonce\)

      \{

         // Проверяем nonce

         // раскодируем из base64 и сверяем

         // в этом примере nonce простой \- поэтому и проверка простая \-

         // сверяем с временем

         DateTime expireTime;

         int numPadChars = nonce\.Length % 4;

         if \(numPadChars > 0\)

            numPadChars = 4 \- numPadChars;

         string newNonce = nonce\.PadRight\(nonce\.Length \+ numPadChars, '='\);

         try

         \{

            byte\[\] decodedBytes = Convert\.FromBase64String\(newNonce\);

            string preNonce = new ASCIIEncoding\(\)\.GetString\(decodedBytes\);

            expireTime = DateTime\.Parse\(preNonce\);

         \}

         catch \(FormatException\)

         \{

            return false;

         \}

         return \(expireTime >= DateTime\.Now\);

      \}

      private string CvtHex\(string sToConvert\)

      \{

         // Хэширование

         Encoding enc = new ASCIIEncoding\(\);

         MD5 md5 = new MD5CryptoServiceProvider\(\);

         byte\[\] bToConvert = md5\.ComputeHash\(enc\.GetBytes\(sToConvert\)\);

         string sConverted = "";

         for \(int i = 0 ; i < 16 ; i\+\+\)

            sConverted \+= String\.Format\("\{0:x02\}", bToConvert\[i\]\);

         return sConverted;

      \}

      private ListDictionary getHeaderParts\(string authorization\)

      \{

         // Функция, которая переводит заголовок HTTP со всем его содержимым

         // в объект ListDictionary

         ListDictionary dict = new ListDictionary\(\);

         string\[\] parts = authorization\.Substring\(7\)\.Split\(new char\[\] \{','\}\);

         foreach \(string part in parts\)

         \{

            string\[\] subParts = part\.Split\(new char\[\] \{'='\}, 2\);

            string key = subParts\[0\]\.Trim\(new char\[\] \{' ', '\\"'\}\);

            string val = subParts\[1\]\.Trim\(new char\[\] \{' ', '\\"'\}\);

            dict\.Add\(key, val\);

         \}

         return dict;

      \}

      private void AccessDenied\(HttpApplication app\)

      \{

         // Вход воспрещён

         // пишем в браузер

         app\.Response\.StatusCode = 401;

         app\.Response\.StatusDescription = "Access Denied";

         app\.Response\.Write\("401 Access Denied"\);

         app\.CompleteRequest\(\);

      \}

      // следующий метод реализует проверку против базы данных

      // на основе ролей

      // если всё нормально, возвращает true и список групп пользовател

      // который нужен для создания экземпляра GenericPrincipal

      // \+ его password

      protected virtual bool AuthenticateAgentDigest\(HttpApplication app, string username, out string password, out string\[\] groups\)

      \{

         password = "";

         groups = null;

         int lagentID = 0;

         string lpageURL = "";

         // экземпляр класса, который осуществляет работу с базой

         SqlDataProvider dataProvider = new SqlDataProvider\(\);

         // проверим есть ли вообще такой юзер

         // если есть \- достанем его password

         // get agent if exists

         lagentID = dataProvider\.getAgentByUsername\(username, out password\);

         if \(lagentID == 0\)

            return false;

         // проверим есть ли вообще у него группы

         // get agent groups

         ArrayList arrAgentsGroups = new ArrayList\(\);

         arrAgentsGroups = dataProvider\.getGroupsByAgentID\(lagentID\);

         if \(arrAgentsGroups\.Count == 0\)

            return false;

         // проверим есть ли группы у запрашиваемой страницы

         // get pages groups

         lpageURL = app\.Request\.Path;

         ArrayList arrPagesGroups = new ArrayList\(\);

         arrPagesGroups = dataProvider\.getGroupsByPageURL\(lpageURL\);

         if \(arrPagesGroups\.Count == 0\)

            return false;

         // проверим если хотя бы одна группа юзера

         // находится в списке групп запрашиваемой страницы

         // если да \- возвращаем true

         // check if at least one agent group is in Page Groups List

         string\[\] pagegroups = \(String\[\]\) arrPagesGroups\.ToArray\(typeof\(String\)\);

         groups = \(string\[\]\) arrAgentsGroups\.ToArray\(typeof\(string\)\);

         foreach \(String groupagentID in groups\)

         \{

            foreach \(String grouppageID in pagegroups\)

            \{

               if \(groupagentID == grouppageID\)

                  return true;

            \}

         \}

         return false;

      \}

   \}

Для подключения данного модуля к веб\-приложению необходимо в файле web\.config в разделе sytem\.web написать:

<httpModules>

<add name="DigestAuthenticationModule" type="HttpDigest\.Components\.AuthDigest, HttpDigest" />

</httpModules>

Отменяем встроенную аутентификацию:

      <authentication mode="None" />

      <authorization>

         <deny users="?" />

      </authorization>

Сохраняем данные для Digest аутентификации \(realm string, алгоритм, qop string, server opaque\):

   <appSettings>

      <add key="HttpDigest\.Components\.AuthDigest\_Realm"     value="testrealm@host\.com" />

      <add key="HttpDigest\.Components\.AuthDigest\_Opaque"    value="5ccc069c403ebaf9f0171e9517f40e41" />

      <add key="HttpDigest\.Components\.AuthDigest\_Algorithm" value="MD5" />

      <add key="HttpDigest\.Components\.AuthDigest\_Qop"       value="auth" />

   </appSettings>

Алгоритм Digest аутентификации не претендует на решение всех задач, связанных с безопасностью в интернете\. Эта схема не кодирует содержимое запроса\-ответа\. Цель Digest заключается в том, чтобы обеспечить систему аутентификации, такую же простую и удобную, как и Basic, но в которой бы отсутствовали недостатки, присущие Basic аутентификации\. Тем не менее эта система гораздо сильнее, чем, например CRAM\-MD5, которая была предложена для LDAP, POP и IMAP \(rfc 2195\)\.

