import { GoogleGenAI, Type } from "@google/genai";

export const GeminiService = {
  /* Fix: Corrected initialization of GoogleGenAI to use process.env.API_KEY directly as per guidelines */
  summarizeMessage: async (messageContent: string): Promise<string> => {
    const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
    try {
      const response = await ai.models.generateContent({
        model: 'gemini-3-flash-preview',
        contents: `Summarize the following user message from a contact form for an MS Resource website in one short sentence. Identify the core intent (e.g., Requesting Info, Complaint, Suggestion). Message: "${messageContent}"`,
      });
      /* Fix: Directly access .text property as per guidelines (not a method) */
      return response.text || "Could not generate summary.";
    } catch (error) {
      console.error("Gemini Error:", error);
      return "Error connecting to AI service.";
    }
  },

  generateAboutSection: async (): Promise<string> => {
      const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
      try {
        const response = await ai.models.generateContent({
            model: 'gemini-3-flash-preview',
            contents: `Write a 2 paragraph "About Us" section for a website called "MS Connect". 
            Paragraph 1: Explain that Multiple Sclerosis is often overlooked compared to other diseases and resources are scattered.
            Paragraph 2: Explain that this platform consolidates MS specialists, rehab centers, support groups, and nutrition specialists to help patients.
            Tone: Professional, empathetic, and modern.`,
        });
        /* Fix: Directly access .text property as per guidelines */
        return response.text || "";
      } catch (error) {
          console.error("Gemini Error:", error);
          return "";
      }
  },

  getZipCoordinates: async (zip: string): Promise<{lat: number, lng: number} | null> => {
    const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
    try {
      const response = await ai.models.generateContent({
        model: 'gemini-3-flash-preview',
        contents: `Return the latitude and longitude coordinates for the center of Michigan zip code: ${zip}. 
        Return ONLY valid JSON. Ensure the coordinates are accurate for Michigan.`,
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              lat: { type: Type.NUMBER, description: "Latitude coordinate" },
              lng: { type: Type.NUMBER, description: "Longitude coordinate" },
            },
            required: ["lat", "lng"],
          },
        },
      });
      
      /* Fix: Directly access .text property as per guidelines */
      const text = response.text;
      if (text) {
        const coords = JSON.parse(text);
        if (typeof coords.lat === 'number' && typeof coords.lng === 'number') {
          return coords;
        }
      }
      return null;
    } catch (error) {
      console.error("Gemini Geocoding Error:", error);
      return null;
    }
  }
};
