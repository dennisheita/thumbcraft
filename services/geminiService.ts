import { GoogleGenAI } from "@google/genai";

export const editThumbnail = async (
  prompt: string,
  base64Image?: string,
): Promise<{ imageUrl: string; message: string }> => {
  const ai = new GoogleGenAI({ apiKey: process.env.API_KEY || '' });
  
  try {
    const systemInstruction = `
      ACT AS: Expert YouTube Thumbnail Designer & Photo Editor.
      GOAL: Create a HIGH-CTR 16:9 thumbnail optimized for YouTube.
      STYLE: 
      - Vibrant, hyper-realistic, and high contrast.
      - Sharp foreground subjects with cinematic depth of field.
      - Dramatic rim lighting and glowing edges where appropriate.
      - Saturated colors that pop on dark mode (YouTube interface).
      - Clean, bold compositions.
      
      CORE RULES:
      - ALWAYS output exactly 16:9 aspect ratio.
      - If a user provides an image, treat it as the "Subject". Modify the background, add lighting, or change the theme as requested while keeping the subject recognizable.
      - If the request is "Remove background", place the subject on a clean, professional studio background or a vibrant solid color with soft lighting.
      - For "Put me in space" or similar environment swaps, match the lighting of the subject to the new background.
      - If no image is provided, generate a complete high-impact 16:9 scene from scratch.
    `;

    const parts: any[] = [{ text: `${systemInstruction}\n\nUSER DIRECTIVE: ${prompt || "Create a viral YouTube thumbnail"}` }];

    if (base64Image) {
      const cleanBase64 = base64Image.includes(',') ? base64Image.split(',')[1] : base64Image;
      parts.push({
        inlineData: {
          mimeType: "image/png",
          data: cleanBase64,
        },
      });
    }

    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash-image',
      contents: [{ parts }],
      config: {
        imageConfig: {
          aspectRatio: "16:9"
        }
      }
    });

    if (!response.candidates?.[0]?.content?.parts) {
      throw new Error("The visual engine failed to process the request.");
    }

    let imageUrl = '';
    let textResponse = "Deployment successful. Your thumbnail is ready.";

    for (const part of response.candidates[0].content.parts) {
      if (part.inlineData) {
        imageUrl = `data:image/png;base64,${part.inlineData.data}`;
      } else if (part.text) {
        textResponse = part.text;
      }
    }

    if (!imageUrl) {
      throw new Error("Visual generation failed to return an asset.");
    }

    return { imageUrl, message: textResponse };
  } catch (error: any) {
    console.error("Gemini Engine Error:", error);
    throw new Error(error.message || "A critical error occurred in the design engine.");
  }
};