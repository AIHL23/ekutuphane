import { Book, Student, Loan, AIAnalysisResult, ModerationSettings } from "../types";
import { getApiUrl } from "./apiBaseUrl";

const AI_API_ENDPOINT = getApiUrl("/api/ai");

const postAiAction = async <T>(action: string, payload: Record<string, unknown>): Promise<T> => {
  const response = await fetch(AI_API_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action, payload }),
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(
      typeof data?.message === "string"
        ? data.message
        : `AI API isteği başarısız oldu (${response.status})`
    );
  }

  return data as T;
};

export const extractBookDetailsFromImage = async (base64Image: string) => {
  try {
    return await postAiAction<Record<string, string> | null>("extractBookDetailsFromImage", {
      base64Image,
    });
  } catch (error) {
    console.error("AI Kitap Analiz Hatası:", error);
    return null;
  }
};

export const getLibraryInsights = async (books: Book[], students: Student[], loans: Loan[]) => {
  try {
    const response = await postAiAction<{ text?: string }>("getLibraryInsights", {
      books,
      students,
      loans,
    });
    return response.text || "Analiz şu an yapılamıyor, lütfen sonra tekrar deneyin.";
  } catch (error) {
    console.error("AI İçgörü Hatası:", error);
    return "Analiz şu an yapılamıyor, lütfen sonra tekrar deneyin.";
  }
};

const fallbackModerationAnalysis = (input: {
  contentType: string;
  text: string;
  context?: string;
  settings?: Partial<ModerationSettings>;
}): AIAnalysisResult => ({
  summary: `${input.contentType} için otomatik analiz tamamlanamadı.`,
  riskLevel: "medium",
  categories: ["manual_review"],
  suggestedAction: "review",
  confidence: 0.35,
  reasoning: "AI servisine erişilemediği veya yanıt çözümlenemediği için içerik manuel incelemeye yönlendirildi.",
  analyzedAt: new Date().toISOString(),
});

export interface ModerateTextOptions {
  contentType?:
    | "post"
    | "post_comment"
    | "virtual_book"
    | "virtual_book_chapter"
    | "virtual_book_comment"
    | "dm_message"
    | "general";
  settings?: Partial<ModerationSettings>;
}

export const analyzeModerationContent = async (input: {
  contentType: string;
  text: string;
  context?: string;
  settings?: Partial<ModerationSettings>;
}): Promise<AIAnalysisResult> => {
  try {
    const response = await postAiAction<AIAnalysisResult>("analyzeModerationContent", input);
    return {
      ...response,
      analyzedAt: response.analyzedAt ? new Date(response.analyzedAt).toISOString() : new Date().toISOString(),
      categories: Array.isArray(response.categories) ? response.categories : ["manual_review"],
      confidence: Number.isFinite(Number(response.confidence))
        ? Math.min(1, Math.max(0, Number(response.confidence)))
        : 0.5,
    };
  } catch (error) {
    console.error("AI Moderasyon Analiz Hatası:", error);
    return fallbackModerationAnalysis(input);
  }
};

export const moderateText = async (
  text: string,
  options: ModerateTextOptions = {}
): Promise<{ isApproved: boolean; reason?: string }> => {
  try {
    return await postAiAction<{ isApproved: boolean; reason?: string }>("moderateText", {
      text,
      options,
    });
  } catch (error) {
    console.error("AI Moderasyon Hatası:", error);
    return { isApproved: false, reason: "AI servisi bağlantı hatası. Lütfen tekrar deneyin." };
  }
};

export const askLibraryAssistant = async (message: string, context: string) => {
  const response = await postAiAction<{ text?: string }>("assistantChat", {
    message,
    context,
  });

  return response.text || "Maalesef yanıt oluşturulamadı.";
};
