/**
 * AI Service for generating note titles and summaries
 * Supports OpenAI API and fallback to simple rule-based generation
 */

// Simple rule-based title generation (fallback)
const generateTitleFromContent = (content) => {
  if (!content || !content.trim()) {
    return null;
  }

  // Remove HTML tags
  const plainText = content.replace(/<[^>]*>/g, '').trim();
  
  if (!plainText) {
    return null;
  }

  // Extract first meaningful sentence or line
  const lines = plainText.split(/\n+/).filter(line => line.trim().length > 0);
  const firstLine = lines[0] || plainText;

  // Take first 50 characters and clean up
  let title = firstLine.substring(0, 50).trim();
  
  // Remove trailing incomplete words
  title = title.replace(/\s+\w*$/, '');
  
  // Remove trailing punctuation (except for question/exclamation)
  title = title.replace(/[.,;:]+$/, '');
  
  // Capitalize first letter
  if (title.length > 0) {
    title = title.charAt(0).toUpperCase() + title.slice(1);
  }

  // If too short, add ellipsis
  if (title.length < 10 && firstLine.length > title.length) {
    title += '...';
  }

  return title || null;
};

/**
 * Generate title using OpenAI API (if configured)
 */
const generateTitleWithAI = async (content) => {
  try {
    // Check if OpenAI is configured
    const OPENAI_API_KEY = process.env.OPENAI_API_KEY;
    
    if (!OPENAI_API_KEY) {
      // Fallback to rule-based generation
      return generateTitleFromContent(content);
    }

    // Remove HTML tags for AI processing
    const plainText = content.replace(/<[^>]*>/g, '').trim();
    
    if (!plainText || plainText.length < 10) {
      return generateTitleFromContent(content);
    }

    // Use OpenAI API
    let OpenAI;
    try {
      OpenAI = require('openai');
    } catch (err) {
      return generateTitleFromContent(content);
    }
    
    const openai = new OpenAI({
      apiKey: OPENAI_API_KEY,
    });

    const prompt = `Generate a concise, descriptive title (maximum 60 characters) for the following note content. Return only the title, no explanation:

${plainText.substring(0, 500)}`;

    const response = await openai.chat.completions.create({
      model: process.env.OPENAI_MODEL || 'gpt-3.5-turbo',
      messages: [
        {
          role: 'system',
          content: 'You are a helpful assistant that generates concise, descriptive titles for notes. Return only the title text, nothing else.'
        },
        {
          role: 'user',
          content: prompt
        }
      ],
      max_tokens: 30,
      temperature: 0.7,
    });

    const aiTitle = response.choices[0]?.message?.content?.trim();
    
    if (aiTitle && aiTitle.length > 0 && aiTitle.length <= 100) {
      return aiTitle;
    }

    // Fallback if AI response is invalid
    return generateTitleFromContent(content);
  } catch (error) {
    console.error('AI title generation failed:', error.message);
    // Fallback to rule-based generation
    return generateTitleFromContent(content);
  }
};

/**
 * Main function to generate title
 * Tries AI first (if configured), falls back to rule-based
 */
const generateNoteTitle = async (content) => {
  if (!content || !content.trim()) {
    return null;
  }

  try {
    // Try AI generation first
    const aiTitle = await generateTitleWithAI(content);
    
    if (aiTitle && aiTitle.length > 0) {
      return aiTitle;
    }

    // Fallback to rule-based
    return generateTitleFromContent(content);
  } catch (error) {
    console.error('Title generation error:', error);
    // Final fallback
    return generateTitleFromContent(content);
  }
};

/**
 * Generate fallback title with timestamp
 */
const generateFallbackTitle = () => {
  const now = new Date();
  const dateStr = now.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  const timeStr = now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
  return `Untitled Note (${dateStr} ${timeStr})`;
};

module.exports = {
  generateNoteTitle,
  generateTitleFromContent,
  generateFallbackTitle
};

