import { GoogleGenAI, GenerateContentResponse } from "@google/genai";
import { Emergency, User } from "../types";

// Helper to safely get the API Key from various environments (Vite, CRA, Standard Node)
const getApiKey = (): string | undefined => {
  // Check standard process.env
  if (typeof process !== 'undefined' && process.env && process.env.API_KEY) {
    return process.env.API_KEY;
  }
  // Check Vite specific environment
  if (typeof import.meta !== 'undefined' && (import.meta as any).env && (import.meta as any).env.VITE_API_KEY) {
    return (import.meta as any).env.VITE_API_KEY;
  }
  // Check React App specific environment
  if (typeof process !== 'undefined' && process.env && process.env.REACT_APP_API_KEY) {
    return process.env.REACT_APP_API_KEY;
  }
  return undefined;
};

// Lazy initialization function
const getAiClient = (): GoogleGenAI => {
  const apiKey = getApiKey();
  if (!apiKey) {
    throw new Error("API Key is missing. Please check your hosting Environment Variables.");
  }
  return new GoogleGenAI({ apiKey: apiKey });
};

// --- IMAGE ANALYSIS FOR INCIDENT REPORTING ---
export const analyzeIncidentImage = async (base64Image: string): Promise<{
    typeId: string | null;
    severity: 'High' | 'Medium' | 'Low';
    description: string;
}> => {
    try {
        const ai = getAiClient();
        const prompt = `
            Analyze this image of a potential emergency situation.
            
            Return a JSON object ONLY with the following structure:
            {
                "type_category": "fire" | "medical" | "security" | "other",
                "severity": "High" | "Medium" | "Low",
                "description_ar": "A short, precise description of the incident in Arabic (max 20 words)."
            }
            
            - Map "type_category" to the closest fit: 
              - Fire/Smoke -> "fire"
              - Injury/Collapse/Medical -> "medical"
              - Fight/Weapon/Intruder -> "security"
              - Other -> "other"
            
            Do not include Markdown formatting (like \`\`\`json). Just the raw JSON string.
        `;

        // Strip the data:image/xyz;base64, prefix if present
        const cleanBase64 = base64Image.split(',')[1] || base64Image;

        const response: GenerateContentResponse = await ai.models.generateContent({
            model: 'gemini-2.5-flash',
            contents: {
                parts: [
                    { inlineData: { mimeType: 'image/jpeg', data: cleanBase64 } },
                    { text: prompt }
                ]
            }
        });

        const text = response.text || "{}";
        // Clean cleanup if model adds markdown blocks
        const jsonStr = text.replace(/```json/g, '').replace(/```/g, '').trim();
        const data = JSON.parse(jsonStr);

        return {
            typeId: data.type_category !== 'other' ? data.type_category : null, // Matches ID in NewEmergency defaults
            severity: data.severity || 'Medium',
            description: data.description_ar || "تحليل الصورة غير متوفر"
        };

    } catch (error) {
        console.error("Gemini Vision Error:", error);
        throw new Error("Failed to analyze image");
    }
};

export const generateEmergencyReport = async (emergency: Emergency, responders: User[]): Promise<string> => {
  try {
    const ai = getAiClient();
    const prompt = `
      قم بإنشاء تقرير مفصل واحترافي باللغة العربية حصراً لحالة الطوارئ التالية.
      
      بيانات الحالة:
      - النوع: ${emergency.typeName}
      - الموقع: ${emergency.locationName}
      - وقت البدء: ${new Date(emergency.createdAt).toLocaleString('ar-EG')}
      - وقت الإغلاق: ${emergency.closedAt ? new Date(emergency.closedAt).toLocaleString('ar-EG') : 'مازالت نشطة'}
      - عدد المستجيبين: ${emergency.responders?.length || 0}
      - ملاحظات أولية: ${emergency.notes || 'لا يوجد'}

      الهيكل المطلوب للتقرير (استخدم Markdown):
      ## 1. ملخص تنفيذي
      وصف موجز للحدث وتأثيره.
      
      ## 2. تحليل الجدول الزمني
      - زمن الاستجابة (الوقت منذ الفتح حتى وصول أول مستجيب - تقديري).
      - مدة الحالة الإجمالية.

      ## 3. تقييم الأداء
      - تقييم كفاءة الفريق بناءً على نوع الحالة (${emergency.typeName}).
      - هل عدد المستجيبين كان كافياً؟

      ## 4. الإجراءات والبروتوكولات
      - ما هي الإجراءات القياسية التي كان يجب اتباعها؟
      
      ## 5. التوصيات والدروس المستفادة
      - نقاط القوة.
      - نقاط الضعف وفرص التحسين.
      
      الرجاء الكتابة بلغة عربية فصحى رسمية وواضحة.
    `;

    // Complex Text Task: Use gemini-3-pro-preview
    const response: GenerateContentResponse = await ai.models.generateContent({
      model: 'gemini-3-pro-preview',
      contents: prompt,
    });

    return response.text || "لم يتم إنشاء التقرير.";
  } catch (error: any) {
    console.error("Gemini API Error:", error);
    if (error.message.includes("API Key is missing")) {
      return "خطأ: مفتاح API غير موجود في إعدادات الاستضافة. يرجى إضافة API_KEY في Environment Variables.";
    }
    return "عذراً، حدث خطأ أثناء إنشاء التقرير بواسطة الذكاء الاصطناعي. تأكد من إعدادات الاستضافة.";
  }
};

export const generateGeneralReport = async (emergencies: Emergency[]): Promise<string> => {
  try {
    const ai = getAiClient();
    
    // Summarize data to avoid token limits with large datasets
    const casesSummary = emergencies.map(e => {
      const duration = e.closedAt ? (e.closedAt - e.createdAt) : (Date.now() - e.createdAt);
      const isOverdue = duration > 15 * 60 * 1000;
      
      return {
        type: e.typeName,
        location: e.locationName,
        date: new Date(e.createdAt).toLocaleDateString('ar-EG'),
        duration_minutes: Math.round(duration / 60000),
        responders_count: e.responders?.length || 0,
        isOverdue: isOverdue ? 'YES' : 'NO'
      };
    });

    const overdueCount = casesSummary.filter(c => c.isOverdue === 'YES').length;

    const prompt = `
      بصفتك مستشاراً استراتيجياً لنظم الطوارئ، قم بتحليل البيانات التالية وكتابة "التقرير التحليلي الشامل" باللغة العربية.

      البيانات (JSON):
      ${JSON.stringify(casesSummary)}

      المطلوب (استخدم Markdown):
      # التقرير التحليلي الشامل للأداء
      
      ## 1. نظرة عامة على البيانات
      - إجمالي الحالات التي تم تحليلها.
      - توزيع الحالات حسب النوع (الأكثر تكراراً).
      - النقاط الساخنة (المواقع الأكثر تعرضاً للحوادث).

      ## 2. كفاءة الاستجابة
      - متوسط زمن التعامل مع الحالات.
      - تحليل الحالات المتأخرة (Overdue): يوجد ${overdueCount} حالة تجاوزت الوقت المسموح. لماذا؟

      ## 3. الاتجاهات والأنماط (Trends)
      - هل هناك أوقات ذروة معينة؟
      - هل هناك علاقة بين الموقع ونوع الطوارئ؟

      ## 4. التنبؤات والمخاطر (Forecasting)
      - ما هي المخاطر المتوقع تصاعدها في الفترة القادمة بناءً على البيانات الحالية؟

      ## 5. التوصيات الاستراتيجية
      - خطة عمل لتحسين زمن الاستجابة.
      - اقتراحات لتدريب الموظفين أو إعادة توزيع الموارد.
      
      التقرير يجب أن يكون باللغة العربية بالكامل وبأسلوب مهني.
    `;

    // Complex Text Task: Use gemini-3-pro-preview
    const response: GenerateContentResponse = await ai.models.generateContent({
      model: 'gemini-3-pro-preview',
      contents: prompt,
    });

    return response.text || "لم يتم إنشاء التقرير الشامل.";

  } catch (error: any) {
     console.error("Gemini API General Report Error:", error);
     if (error.message.includes("API Key is missing")) {
        return "خطأ: مفتاح API مفقود. يرجى مراجعة إعدادات الاستضافة.";
     }
     return "عذراً، حدث خطأ أثناء إنشاء التقرير الشامل.";
  }
};

export const generatePredictiveAnalysis = async (emergencies: Emergency[]): Promise<string> => {
    try {
        const ai = getAiClient();
        
        // Prepare data focused on timing and frequency
        const dataPoints = emergencies.map(e => ({
            type: e.typeName,
            location: e.locationName,
            hourOfDay: new Date(e.createdAt).getHours(),
            dayOfWeek: new Date(e.createdAt).getDay(),
            responseGap: e.responders && e.responders.length > 0 ? 'Responded' : 'No Response',
            duration: e.closedAt ? (e.closedAt - e.createdAt) / 60000 : 'Active'
        }));

        const prompt = `
            تقمص دور خبير تحليل بيانات وتنبؤ بالمخاطر. قم بتحليل البيانات المرفقة لحوادث سابقة وتوليد "تقرير استشراف المستقبل الاستراتيجي" باللغة العربية.

            البيانات (JSON):
            ${JSON.stringify(dataPoints.slice(0, 100))}

            المحتوى المطلوب للتقرير (باللغة العربية):
            
            # تقرير الاستشراف المستقبلي وتوقع المخاطر

            ## 1. تحديد نقاط الاختناق (Bottlenecks)
            - تحليل العلاقة بين الموقع، النوع، والمدة الزمنية.
            - أين تحدث أطول فترات الاستجابة؟ ولماذا؟
            
            ## 2. النمذجة التنبؤية (Predictive Modeling)
            - بناءً على أنماط الوقت واليوم:
              أ) ما هو نوع الطوارئ الأكثر احتمالاً للحدوث في الـ 24 ساعة القادمة؟
              ب) ما هو الموقع ذو الاحتمالية الأعلى للحوادث في الأسبوع القادم؟
            
            ## 3. استراتيجية توزيع الموارد
            - توصيات دقيقة حول أين يجب تمركز المستجيبين خلال ساعات الذروة.
            
            ## 4. مؤشر الثقة
            - حدد درجة ثقة (منخفضة/متوسطة/عالية) في هذه التوقعات بناءً على كمية البيانات.

            الرجاء استخدام تنسيق Markdown وعناوين واضحة باللغة العربية.
        `;

        const response: GenerateContentResponse = await ai.models.generateContent({
            model: 'gemini-3-pro-preview',
            contents: prompt,
        });

        return response.text || "فشل إنشاء التحليل التنبؤي.";
    } catch (error) {
        console.error("Gemini Predictive Error", error);
        return "فشل إنشاء التحليل التنبؤي.";
    }
};

export const generateCriticalSummary = async (emergency: Emergency): Promise<string> => {
  try {
    const ai = getAiClient();
    
    const durationMins = Math.floor((Date.now() - emergency.createdAt) / 60000);
    const prompt = `
      السياق: لوحة تحكم نظام الاستجابة للطوارئ.
      تفاصيل الحالة النشطة:
      - النوع: ${emergency.typeName}
      - الموقع: ${emergency.locationName}
      - المدة النشطة: ${durationMins} دقيقة
      - الحالة: ${emergency.escalated ? 'تم التصعيد (خطير)' : 'نشط'}

      المهمة: اكتب ملخصاً عاجلاً ومقتضباً جداً (جملة أو جملتين كحد أقصى) باللغة العربية يركز على:
      1. نوع الخطر.
      2. الموقع.
      3. مستوى الاستعجال (اذكر "حرج" أو "خطير" إذا لزم الأمر).

      مثال للمخرج المطلوب: "تنبيه حرج: حريق نشط في المبنى الرئيسي يتطلب إخلاء فوري."
    `;

    // Basic Text Task: Use gemini-2.5-flash
    const response: GenerateContentResponse = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
    });

    return response.text || "تنبيه حرج: انتباه للحالة النشطة.";
  } catch (error) {
    console.error("Gemini API Critical Summary Error:", error);
    return "انتباه: حالة طوارئ نشطة تتطلب المتابعة.";
  }
}