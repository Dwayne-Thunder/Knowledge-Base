using System.Collections.Generic;
using System.Xml.Serialization;
using APEX.Server.Properties;
using System.Xml.Schema;
using System.Reflection;
using System.Threading;
using Notung.Logging;
using Notung.Loader;
using System.Linq;
using System.Net;
using System.Xml;
using Notung.Net;
using System.IO;
using System;

namespace APEX.Server
{
    class Program
    {
        static void Main(string[] args)
        {
            AppDomain.CurrentDomain.UnhandledException +=
                (sender, e) => LogManager.GetLogger(typeof(Program)).Fatal("Fatal error", e.ExceptionObject as Exception);

            var listener = new HttpListener();

            Console.WriteLine("Используемый протокол: {0}\n", Settings.Default.UseSSL ? "https" : "http");

            foreach (var addr in GetAllHosts())
            {
                if (Settings.Default.UseSSL && !addr.Value)
                    continue;

                Console.WriteLine(addr.Key);
                Console.WriteLine();

                listener.Prefixes.Add(string.Format("{0}://{1}:{2}/", Settings.Default.UseSSL ? "https" : "http", addr.Key, Settings.Default.Port));
            }

            listener.Prefixes.Add("http://localhost:14488/ModelService/");

            listener.AuthenticationSchemeSelectorDelegate = request =>
            {
                if ("APEX.Launcher".Equals(request.UserAgent))
                    return Settings.Default.Authentication;
                else
                    return Settings.Default.WebAuthentication;
            };

            Console.WriteLine("UseSSL: {0}, Port: {1}, Authentication: {2}", Settings.Default.UseSSL, Settings.Default.Port, Settings.Default.Authentication);

            Console.WriteLine();
            Console.WriteLine("Ожидание подключений...");
            Console.WriteLine();

            LogManager.AddAppender(new ConsoleAppender());
            LogManager.SetMainThreadInfo(new CurrentMainThreadInfo());

            var wsdlThread = new Thread(() => HandleWsdlRequests(listener));
            wsdlThread.Start();

            if (Settings.Default.RawTcp)
            {
                using (var host = new TcpServiceHost(new DataContractSerializationFactory(),
                    new IPEndPoint(IPAddress.Loopback, Settings.Default.Port), 10))
                {
                    host.AddService(Factory.Wrapper(new ModelService()));
                    host.Start();
                    Console.ReadLine();
                }
            }
            else
            {
                using (var host = new HttpServiceHost(new DataContractSerializationFactory(), listener))
                {
                    host.AddService(Factory.Wrapper(new ModelService()));
                    host.Start();
                    Console.ReadLine();
                }
            }

            wsdlThread.Abort();
        }

        #region [ Generate WSDL ]

        private static void HandleWsdlRequests(HttpListener listener)
        {
            listener.Start();
            Console.WriteLine("WSDL сервер запущен. Слушаем на http://localhost:14488/ModelService/");

            while (true)
            {
                try
                {
                    HttpListenerContext context = listener.GetContext();
                    HttpListenerRequest request = context.Request;

                    if (request.Url.AbsolutePath.EndsWith("/ModelService") && request.Url.Query.Contains("wsdl"))
                    {
                        IRpcServiceInfo serviceInfo = RpcServiceInfo.GetByName("ModelService");
                        string wsdl = GenerateWsdl(serviceInfo);

                        HttpListenerResponse response = context.Response;

                        byte[] buffer = System.Text.Encoding.UTF8.GetBytes(wsdl);

                        response.ContentLength64 = buffer.Length;
                        response.ContentType = "text/xml";

                        Stream output = response.OutputStream;

                        output.Write(buffer, 0, buffer.Length);
                        output.Close();

                        // Проверки сгенерированного WSDL.
                        ValidateWsdl(wsdl);
                    }
                }
                catch (ThreadAbortException)
                {
                    break;
                }
                catch (Exception ex)
                {
                    Console.WriteLine($"Ошибка при обработке WSDL запроса: {ex.Message}");
                    // HttpListenerResponse response = context.Response;
                    // response.StatusCode = 500;
                    // response.Close(); 
                }
            }
        }

        private static string GenerateWsdl(IRpcServiceInfo serviceInfo)
        {
            Console.WriteLine("Начало генерации WSDL для сервиса: " + serviceInfo.ServiceName);

            var wsdl = new WsdlDocument
            {
                TargetNamespace = "http://tempuri.org/",
                ServiceName = serviceInfo.ServiceName,
                Types = new WsdlTypes(),
                Messages = new List<WsdlMessage>(),
                PortType = new WsdlPortType { Name = serviceInfo.ServiceName + "PortType" },
                Binding = new WsdlBinding
                {
                    Name = serviceInfo.ServiceName + "Binding",
                    Type = serviceInfo.ServiceName + "PortType",
                    SoapBinding = new WsdlSoapBinding
                    {
                        Style = "document",
                        Transport = "http://schemas.xmlsoap.org/soap/http"
                    }
                },
                Service = new WsdlService
                {
                    Name = serviceInfo.ServiceName,
                    Port = new WsdlPort
                    {
                        Name = serviceInfo.ServiceName + "Port",
                        Binding = serviceInfo.ServiceName + "Binding",
                        SoapAddress = new WsdlSoapAddress { Location = "http://localhost:14488/ModelService" }
                    }
                }
            };

            var methods = typeof(ModelService)
                .GetMethods(BindingFlags.Public | BindingFlags.Instance)
                .Where(m => m.GetCustomAttribute<RpcOperationAttribute>() != null)
                .ToList();

            Console.WriteLine($"Найдено методов с атрибутом RpcOperation: {methods.Count}");

            foreach (var method in methods)
            {
                string methodName = serviceInfo.GetMethodName(method);
                var operationInfo = serviceInfo.GetOperationInfo(methodName);

                Console.WriteLine($"Обработка метода: {methodName}");

                string inputMessageName = methodName + "SoapIn";
                string outputMessageName = methodName + "SoapOut";

                AddTypeToSchema(wsdl.Types.Schema, operationInfo.RequestType);
                AddTypeToSchema(wsdl.Types.Schema, operationInfo.ResponseType);

                wsdl.Messages.Add(new WsdlMessage { Name = inputMessageName, Part = new WsdlPart { Name = "parameters", Element = operationInfo.RequestType.Name } });
                wsdl.Messages.Add(new WsdlMessage { Name = outputMessageName, Part = new WsdlPart { Name = "parameters", Element = operationInfo.ResponseType.Name } });

                var operation = new WsdlOperation
                {
                    Name = methodName,
                    Input = new WsdlOperationIO { Message = inputMessageName },
                    Output = new WsdlOperationIO { Message = outputMessageName },
                };

                // Добавление документации: Если есть XML-документация
                AddDocumentation(operation, method);

                // Обработка исключений и добавления их в WSDL. 
                AddFaults(operation, method, wsdl);

                wsdl.PortType.Operations.Add(operation);

                wsdl.Binding.Operations.Add(new WsdlBindingOperation
                {
                    Name = methodName,
                    SoapOperation = new WsdlSoapOperation { SoapAction = "http://tempuri.org/" + methodName },
                    Input = new WsdlBindingOperationIO { SoapBody = new WsdlSoapBody { Use = "literal" } },
                    Output = new WsdlBindingOperationIO { SoapBody = new WsdlSoapBody { Use = "literal" } }
                });
            }

            var serializer = new XmlSerializer(typeof(WsdlDocument));
            var ns = new XmlSerializerNamespaces();

            ns.Add("wsdl", "http://schemas.xmlsoap.org/wsdl/");
            ns.Add("soap", "http://schemas.xmlsoap.org/wsdl/soap/");
            ns.Add("xsd", "http://www.w3.org/2001/XMLSchema");
            ns.Add("tns", wsdl.TargetNamespace);

            using (var stringWriter = new StringWriter())
            {
                using (var xmlWriter = XmlWriter.Create(stringWriter, new XmlWriterSettings { Indent = true }))
                {
                    serializer.Serialize(xmlWriter, wsdl, ns);
                }

                Console.WriteLine("Генерация WSDL завершена");
                Console.WriteLine($"Добавлено сообщений: {wsdl.Messages.Count}");
                Console.WriteLine($"Добавлено операций: {wsdl.PortType.Operations.Count}");
                Console.WriteLine($"Добавлено привязок: {wsdl.Binding.Operations.Count}");

                return stringWriter.ToString();
            }
        }

        private static void AddTypeToSchema(XmlSchema schema, Type type)
        {
            if (schema.Elements[new XmlQualifiedName(type.Name, "http://tempuri.org/")] != null)
                return;

            Console.WriteLine($"Добавление типа в схему: {type.Name}");

            var element = new XmlSchemaElement { Name = type.Name };

            if (type.IsArray || (type.IsGenericType && type.GetGenericTypeDefinition() == typeof(List<>)))
            {
                var arrayType = type.IsArray ? type.GetElementType() : type.GetGenericArguments()[0];

                var complexType = new XmlSchemaComplexType();
                var sequence = new XmlSchemaSequence();

                var itemElement = new XmlSchemaElement
                {
                    Name = "Item",
                    SchemaTypeName = GetXsdTypeName(arrayType)
                };

                sequence.Items.Add(itemElement);
                complexType.Particle = sequence;
                element.SchemaType = complexType;

                if (!IsSimpleType(arrayType))
                    AddTypeToSchema(schema, arrayType);
            }
            else if (!IsSimpleType(type))
            {
                var complexType = new XmlSchemaComplexType();
                var sequence = new XmlSchemaSequence();

                foreach (var property in type.GetProperties())
                {
                    Console.WriteLine($"  Обработка свойства: {property.Name}");

                    var propertyElement = new XmlSchemaElement
                    {
                        Name = property.Name,
                        SchemaTypeName = GetXsdTypeName(property.PropertyType)
                    };

                    sequence.Items.Add(propertyElement);

                    if (!IsSimpleType(property.PropertyType))
                        AddTypeToSchema(schema, property.PropertyType);
                }

                complexType.Particle = sequence;
                element.SchemaType = complexType;
            }
        }

        private static XmlQualifiedName GetXsdTypeName(Type type)
        {
            if (IsSimpleType(type))
            {
                return new XmlQualifiedName(GetXsdType(type), "http://www.w3.org/2001/XMLSchema");
            }
            else if (type.IsArray)
            {
                return new XmlQualifiedName(type.GetElementType().Name + "Array", "http://tempuri.org/");
            }
            else
            {
                return new XmlQualifiedName(type.Name, "http://tempuri.org/");
            }
        }

        private static bool IsSimpleType(Type type)
            => type.IsPrimitive || type == typeof(string) || type == typeof(decimal) || type == typeof(DateTime);

        private static string GetXsdType(Type type)
        {
            if (type == typeof(int)) return "int";
            if (type == typeof(long)) return "long";
            if (type == typeof(string)) return "string";
            if (type == typeof(bool)) return "boolean";
            if (type == typeof(DateTime)) return "dateTime";
            if (type == typeof(float)) return "float";
            if (type == typeof(double)) return "double";
            if (type == typeof(decimal)) return "decimal";
            if (type == typeof(byte)) return "byte";
            if (type == typeof(Guid)) return "string";
            return "anyType";
        }

        private static void AddDocumentation(WsdlOperation operation, MethodInfo method)
        {
            var xmlDoc = method.GetCustomAttribute<System.ComponentModel.DescriptionAttribute>();
            operation.Documentation = xmlDoc != null ? xmlDoc.Description : $"Operation: {method.Name}";
        }

        private static void ValidateWsdl(string wsdlContent)
        {
            try
            {
                var settings = new XmlReaderSettings
                {
                    ValidationType = ValidationType.Schema
                };

                settings.ValidationFlags |= XmlSchemaValidationFlags.ProcessInlineSchema;
                settings.ValidationFlags |= XmlSchemaValidationFlags.ProcessSchemaLocation;
                settings.ValidationFlags |= XmlSchemaValidationFlags.ReportValidationWarnings;

                settings.ValidationEventHandler +=
                    (sender, e) =>
                    {
                        Console.WriteLine($"WSDL Validation {e.Severity}: {e.Message}");
                    };

                using (var stringReader = new StringReader(wsdlContent))
                using (var reader = XmlReader.Create(stringReader, settings))
                {
                    while (reader.Read()) { }
                }
                Console.WriteLine("WSDL успешно прошел валидацию");
            }
            catch (Exception ex)
            {
                Console.WriteLine($"Ошибка при валидации WSDL: {ex.Message}");
            }
        }

        private static void AddFaults(WsdlOperation operation, MethodInfo method, WsdlDocument wsdl)
        {
            var exceptionTypes = method.GetCustomAttributes<ThrowsAttribute>()
                .Select(a => a.ExceptionType)
                .Distinct()
                .ToList();

            foreach (var exceptionType in exceptionTypes)
            {
                string faultMessageName = $"{method.Name}{exceptionType.Name}Fault";

                wsdl.Messages.Add(new WsdlMessage
                {
                    Name = faultMessageName,
                    Part = new WsdlPart { Name = "detail", Element = exceptionType.Name }
                });

                operation.Faults.Add(new WsdlOperationIO
                {
                    Message = faultMessageName
                });

                AddTypeToSchema(wsdl.Types.Schema, exceptionType);
            }
        }

        #endregion

        private static Dictionary<string, bool> GetAllHosts()
        {
            Dictionary<string, bool> hosts = new Dictionary<string, bool>
            {
                { IPAddress.Loopback.ToString(), false }
            };

            foreach (var addr in Dns.GetHostAddresses(Dns.GetHostName()))
            {
                if (addr.AddressFamily == System.Net.Sockets.AddressFamily.InterNetworkV6)
                    continue;

                hosts[addr.ToString()] = false;
            }

            foreach (var site in Settings.Default.Sites)
                hosts.Add(site, true);

            return hosts;
        }
    }

    //  public class FakeModelService : IModelService, IBinaryService
    //  {
    //    public void StreamExchange(string command, System.IO.Stream request, System.IO.Stream response)
    //    {
    //      var reader = new StreamReader(request);

    //      var text = reader.ReadToEnd();

    //      var writer = new StreamWriter(response);
    //      writer.WriteLine(" { " + text.ToUpper() + " } ");
    //      writer.Flush();
    //    }

    //    public byte[] BinaryExchange(string command, byte[] data)
    //    {
    //      var text = Encoding.UTF8.GetString(data);

    //      text = " {" + text.Trim().ToUpper() + command + "} ";

    //      return Encoding.UTF8.GetBytes(text);
    //    }

    //    public ModelEntry[] GetModels()
    //    {
    //      return new ModelEntry[]
    //      {
    //        new ModelEntry { ID = 1, Name = "AGROTOOL" },
    //        new ModelEntry { ID = 2, Name = "MONICA" },
    //        new ModelEntry { ID = 3, Name = "DSSAT" },
    //        new ModelEntry { ID = 4, Name = "WOFOST" },
    //        new ModelEntry { ID = 5, Name = "AgMIP" }
    //      };
    //    }

    //    public ProjectEntry[] GetProjects(int modelId)
    //    {
    //      var list = new string[]{"Меньково (Почва - Технология)\t17.12.2011\t54\t0\n",
    //"Саратов Без Поливов\t02.01.2012\t12\t11\n",
    //"Саратов - Оптимизация полива\t02.01.2012\t693\t693\n",
    //"Саратов Полив с 0.45\t04.01.2012\t198\t198\n",
    //"Саратов демо 1\t13.01.2012\t4\t4\n",
    //"Проверка реалий прогноза\t08.02.2012\t10\t10\n",
    //"Погода76-остальное72\t08.02.2012\t1\t1"};

    //      ProjectEntry[] entries = new ProjectEntry[list.Length];
    //      int i =0;
    //      foreach (var line in list)
    //      {
    //        var words = line.Split('\t');

    //        entries[i++] = new ProjectEntry
    //        {
    //          ID = modelId,
    //          Name = words[0],
    //          CreatedDate = DateTime.Parse(words[1]),
    //          ScenarioCount = int.Parse(words[2]),
    //          ScenarioCalculated = int.Parse(words[3])
    //        };
    //      }

    //      return entries;
    //    }

    //    public void Check() { }

    //    public Guid StartCalculation(Dictionary<int, ScenarioData> scenarioData, HashSet<int> rotationStarts)
    //    {
    //      if (scenarioData != null)
    //      {
    //        foreach (var kv in scenarioData)
    //        {
    //          Console.WriteLine("Key: {0}, Model: {1}", kv.Key, kv.Value.ModelName);
    //        }
    //      }

    //      return Guid.NewGuid();
    //    }

    //    public CalculationState GetCalcuilationStatus(Guid calculationGuid)
    //    {
    //      return new CalculationState { Status = CalculationStatus.Completed, Percentage = 100 };
    //    }

    //    public Dictionary<int, ModelResults> GetResults(Guid calculationGuid)
    //    {
    //      return new Dictionary<int, ModelResults>
    //      {
    //      };
    //    }
    //  }
}


[AttributeUsage(AttributeTargets.Method, AllowMultiple = true)]
public class ThrowsAttribute : Attribute
{
    public Type ExceptionType { get; }

    public ThrowsAttribute(Type exceptionType)
    {
        ExceptionType = exceptionType;
    }
}

/// <summary>
/// Представляет корневой элемент WSDL документа.
/// </summary>
[XmlRoot("definitions", Namespace = "http://schemas.xmlsoap.org/wsdl/")]
public class WsdlDocument
{
    [XmlAttribute("targetNamespace")]
    public string TargetNamespace { get; set; }

    [XmlAttribute("name")]
    public string ServiceName { get; set; }

    [XmlElement("types")]
    public WsdlTypes Types { get; set; }

    [XmlElement("message")]
    public List<WsdlMessage> Messages { get; set; }

    [XmlElement("portType")]
    public WsdlPortType PortType { get; set; }

    [XmlElement("binding")]
    public WsdlBinding Binding { get; set; }

    [XmlElement("service")]
    public WsdlService Service { get; set; }

    [XmlNamespaceDeclarations]
    public XmlSerializerNamespaces Namespaces { get; set; }

    public WsdlDocument()
    {
        Namespaces = new XmlSerializerNamespaces();
        Namespaces.Add("soap", "http://schemas.xmlsoap.org/wsdl/soap/");
        Namespaces.Add("xsd", "http://www.w3.org/2001/XMLSchema");
        Namespaces.Add("tns", "http://tempuri.org/");
    }
}

/// <summary>
/// Представляет секцию types в WSDL документе.
/// </summary>
public class WsdlTypes
{
    [XmlElement("schema", Namespace = "http://www.w3.org/2001/XMLSchema")]
    public XmlSchema Schema { get; set; }

    public WsdlTypes()
    {
        Schema = new XmlSchema();
    }
}

/// <summary>
/// Представляет сообщение в WSDL документе.
/// </summary>
public class WsdlMessage
{
    [XmlAttribute("name")]
    public string Name { get; set; }

    [XmlElement("part")]
    public WsdlPart Part { get; set; }
}

/// <summary>
/// Представляет часть сообщения в WSDL документе.
/// </summary>
public class WsdlPart
{
    [XmlAttribute("name")]
    public string Name { get; set; }

    [XmlAttribute("element")]
    public string Element { get; set; }
}

/// <summary>
/// Представляет portType в WSDL документе.
/// </summary>
public class WsdlPortType
{
    [XmlAttribute("name")]
    public string Name { get; set; }

    [XmlElement("operation")]
    public List<WsdlOperation> Operations { get; set; }

    public WsdlPortType()
    {
        Operations = new List<WsdlOperation>();
    }
}

/// <summary>
/// Представляет операцию в WSDL документе.
/// </summary>
public class WsdlOperation
{
    [XmlAttribute("name")]
    public string Name { get; set; }

    [XmlElement("documentation", Namespace = "http://schemas.xmlsoap.org/wsdl/")]
    public string Documentation { get; set; }

    [XmlElement("input")]
    public WsdlOperationIO Input { get; set; }

    [XmlElement("output")]
    public WsdlOperationIO Output { get; set; }

    [XmlElement("fault")]
    public List<WsdlOperationIO> Faults { get; set; } = new List<WsdlOperationIO>();
}

/// <summary>
/// Представляет входные/выходные данные операции в WSDL документе.
/// </summary>
public class WsdlOperationIO
{
    [XmlAttribute("message")]
    public string Message { get; set; }
}

/// <summary>
/// Представляет binding в WSDL документе.
/// </summary>
public class WsdlBinding
{
    [XmlAttribute("name")]
    public string Name { get; set; }

    [XmlAttribute("type")]
    public string Type { get; set; }

    [XmlElement("soap:binding", Namespace = "http://schemas.xmlsoap.org/wsdl/soap/")]
    public WsdlSoapBinding SoapBinding { get; set; }

    [XmlElement("operation")]
    public List<WsdlBindingOperation> Operations { get; set; }

    public WsdlBinding()
    {
        Operations = new List<WsdlBindingOperation>();
    }
}

/// <summary>
/// Представляет SOAP binding в WSDL документе.
/// </summary>
public class WsdlSoapBinding
{
    [XmlAttribute("style")]
    public string Style { get; set; }

    [XmlAttribute("transport")]
    public string Transport { get; set; }
}

/// <summary>
/// Представляет операцию в binding секции WSDL документа.
/// </summary>
public class WsdlBindingOperation
{
    [XmlAttribute("name")]
    public string Name { get; set; }

    [XmlElement("soap:operation", Namespace = "http://schemas.xmlsoap.org/wsdl/soap/")]
    public WsdlSoapOperation SoapOperation { get; set; }

    [XmlElement("input")]
    public WsdlBindingOperationIO Input { get; set; }

    [XmlElement("output")]
    public WsdlBindingOperationIO Output { get; set; }
}

/// <summary>
/// Представляет SOAP операцию в WSDL документе.
/// </summary>
public class WsdlSoapOperation
{
    [XmlAttribute("soapAction")]
    public string SoapAction { get; set; }
}

/// <summary>
/// Представляет входные/выходные данные операции в binding секции WSDL документа.
/// </summary>
public class WsdlBindingOperationIO
{
    [XmlElement("soap:body", Namespace = "http://schemas.xmlsoap.org/wsdl/soap/")]
    public WsdlSoapBody SoapBody { get; set; }
}

/// <summary>
/// Представляет SOAP body в WSDL документе.
/// </summary>
public class WsdlSoapBody
{
    [XmlAttribute("use")]
    public string Use { get; set; }
}

/// <summary>
/// Представляет service в WSDL документе.
/// </summary>
public class WsdlService
{
    [XmlAttribute("name")]
    public string Name { get; set; }

    [XmlElement("port")]
    public WsdlPort Port { get; set; }
}

/// <summary>
/// Представляет port в WSDL документе.
/// </summary>
public class WsdlPort
{
    [XmlAttribute("name")]
    public string Name { get; set; }

    [XmlAttribute("binding")]
    public string Binding { get; set; }

    [XmlElement("soap:address", Namespace = "http://schemas.xmlsoap.org/wsdl/soap/")]
    public WsdlSoapAddress SoapAddress { get; set; }
}

/// <summary>
/// Представляет SOAP адрес в WSDL документе.
/// </summary>
public class WsdlSoapAddress
{
    [XmlAttribute("location")]
    public string Location { get; set; }
}