/**
 * Greeting and Thanks Detection Service.
 *
 * Intercepts conversational pleasantries (greetings and thank-you messages)
 * across English, Hindi, and Marathi to provide instant, friendly replies
 * without invoking AI models and without consuming workspace message quotas.
 */

export interface GreetingResponse {
  isHandled: boolean;
  type?: 'greeting' | 'thanks';
  language?: 'en' | 'hi' | 'mr';
  reply?: string;
}

// Normalize by stripping punctuation, emojis, and collapsing whitespace
function cleanInput(text: string): string {
  return text
    .toLowerCase()
    .replace(/\p{Extended_Pictographic}|\uFE0F/gu, '')
    .replace(/[.,\/#!$%\^&\*;:{}=\-_`~()?'"!\।\॥]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

const EN_GREETINGS = new Set([
  'hi',
  'hello',
  'hey',
  'hey there',
  'hello there',
  'hi there',
  'good morning',
  'good afternoon',
  'good evening',
  'good night',
  'gm',
  'gn',
  'greetings',
  'howdy',
  'hola',
  'yo',
  'sup',
  'whats up',
]);

const EN_THANKS = new Set([
  'thanks',
  'thank you',
  'thank you so much',
  'thank you very much',
  'thanks a lot',
  'thanks so much',
  'thx',
  'ty',
  'thnx',
  'thanx',
  'tysm',
  'thank u',
  'thankyou',
  'appreciate it',
  'much appreciated',
  'ok thanks',
  'okay thanks',
  'ok thank you',
  'okay thank you',
]);

const EN_SMALL_TALK_STATUS = new Set([
  'how are you',
  'how are u',
  'how r u',
  'how r you',
  'hru',
  'how are you doing',
  'how do you do',
  'how is it going',
  'kaise ho',
  'kaise ho aap',
  'kya haal hai',
  'kasa kay',
  'kase ahat',
]);

const EN_BOT_HELP = new Set([
  'who are you',
  'what are you',
  'what is your name',
  'what can you do',
  'how can you help',
  'how can you help me',
  'what can you help me with',
  'what can i ask',
  'help',
  'help me',
  'i need help',
  'need help',
  'i have a doubt',
  'have a doubt',
  'i have a question',
  'have a question',
]);

const EN_FAREWELL_OR_ACK = new Set([
  'bye',
  'goodbye',
  'good bye',
  'see you',
  'cya',
  'take care',
  'tc',
  'ok',
  'okay',
  'got it',
  'alright',
  'great',
  'awesome',
  'cool',
  'nice',
  'understood',
]);

const ROMANIZED_INDIC_GREETINGS = new Set([
  'namaste',
  'namastey',
  'namaskar',
  'namaskaar',
  'pranam',
  'pranaam',
]);

const ROMANIZED_INDIC_THANKS = new Set([
  'dhanyawad',
  'dhanyavaad',
  'shukriya',
  'shukriyaa',
]);

const HI_GREETINGS = new Set([
  'नमस्ते',
  'नमस्कार',
  'प्रणाम',
  'हेलो',
  'हाय',
  'शुभ प्रभात',
]);

const HI_THANKS = new Set([
  'धन्यवाद',
  'शुक्रिया',
  'बहुत धन्यवाद',
  'बहुत शुक्रिया',
  'थैंक यू',
]);

const MR_GREETINGS = new Set([
  'नमस्कार',
  'शुभ प्रभात',
  'हॅलो',
]);

const MR_THANKS = new Set([
  'धन्यवाद',
  'मनःपूर्वक धन्यवाद',
  'खूप खूप धन्यवाद',
  'खूप धन्यवाद',
]);

function matchesStretchedGreeting(cleaned: string): boolean {
  return (
    /^h+i+(\s+there)?$/.test(cleaned) ||
    /^h+e+y+(\s+there)?$/.test(cleaned) ||
    /^h+e+l+o+(\s+there)?$/.test(cleaned) ||
    /^h+l+[ow]+$/.test(cleaned) ||
    /^y+o+$/.test(cleaned) ||
    /^h+o+l+a+$/.test(cleaned)
  );
}

function matchesStretchedThanks(cleaned: string): boolean {
  return (
    /^t+h+(a|e)?n+k+s*$/.test(cleaned) ||
    /^t+h+x+$/.test(cleaned)
  );
}

function matchesStretchedAckOrBye(cleaned: string): boolean {
  return (
    /^o+k+a*y*$/.test(cleaned) ||
    /^b+y+e+$/.test(cleaned)
  );
}

export function detectGreetingOrThanks(input: string, workspaceName?: string): GreetingResponse {
  const cleaned = cleanInput(input);
  if (!cleaned) {
    return { isHandled: false };
  }

  const wsName = workspaceName ? ` ${workspaceName}` : '';

  // Marathi checks (specific phrases and greetings)
  if (MR_THANKS.has(cleaned) && (cleaned.includes('खूप') || cleaned.includes('मनःपूर्वक'))) {
    return {
      isHandled: true,
      type: 'thanks',
      language: 'mr',
      reply: 'आपले स्वागत आहे! आपल्याला आणखी काही मदत हवी असल्यास नक्की सांगा.',
    };
  }

  if (MR_GREETINGS.has(cleaned)) {
    return {
      isHandled: true,
      type: 'greeting',
      language: 'mr',
      reply: `नमस्कार! मी${wsName} सहाय्यक आहे. मी तुम्हाला कशी मदत करू शकतो? तुम्ही आमच्या सेवा किंवा धोरणांबद्दल विचारू शकता.`,
    };
  }

  // Hindi checks
  if (HI_GREETINGS.has(cleaned)) {
    return {
      isHandled: true,
      type: 'greeting',
      language: 'hi',
      reply: `नमस्ते! मैं${wsName} सहायता सहायक हूँ। मैं आपकी क्या सहायता कर सकता हूँ? आप हमारी नीतियों या सेवाओं के बारे में प्रश्न पूछ सकते हैं।`,
    };
  }

  if (HI_THANKS.has(cleaned)) {
    return {
      isHandled: true,
      type: 'thanks',
      language: 'hi',
      reply: 'आपका स्वागत है! यदि आपको किसी अन्य सहायता की आवश्यकता हो तो अवश्य बताएं।',
    };
  }

  // English & Romanized greetings (including stretched casual variants like "hii", "heyy", "helloo")
  if (EN_GREETINGS.has(cleaned) || ROMANIZED_INDIC_GREETINGS.has(cleaned) || matchesStretchedGreeting(cleaned)) {
    return {
      isHandled: true,
      type: 'greeting',
      language: 'en',
      reply: `Hello! How can I help you today? Feel free to ask any question about${wsName ? ` ${workspaceName}'s` : ''} policies, pricing, or documentation.`,
    };
  }

  // Conversational status check ("how are you", "kaise ho", "kasa kay")
  if (EN_SMALL_TALK_STATUS.has(cleaned)) {
    return {
      isHandled: true,
      type: 'greeting',
      language: 'en',
      reply: `I'm doing great, thanks for asking! How can I assist you today? Feel free to ask any question about${wsName ? ` ${workspaceName}'s` : ''} services, policies, or documentation.`,
    };
  }

  // Assistant identity / capability questions ("who are you", "what can you do", "help")
  if (EN_BOT_HELP.has(cleaned)) {
    return {
      isHandled: true,
      type: 'greeting',
      language: 'en',
      reply: `I'm the${wsName} AI Assistant! I can answer your questions in English, Hindi, or Marathi based on our official documentation. Ask me anything about${workspaceName ? ` ${workspaceName}'s` : ''} features, pricing, or policies.`,
    };
  }

  // English & Romanized thanks
  if (EN_THANKS.has(cleaned) || ROMANIZED_INDIC_THANKS.has(cleaned) || matchesStretchedThanks(cleaned)) {
    return {
      isHandled: true,
      type: 'thanks',
      language: 'en',
      reply: "You're welcome! Let me know if you need help with anything else.",
    };
  }

  // Casual acknowledgements & farewells ("ok", "okay", "bye", "goodbye")
  if (EN_FAREWELL_OR_ACK.has(cleaned) || matchesStretchedAckOrBye(cleaned)) {
    return {
      isHandled: true,
      type: 'thanks',
      language: 'en',
      reply: 'Glad to help! Feel free to reach out anytime if you have more questions.',
    };
  }

  return { isHandled: false };
}
