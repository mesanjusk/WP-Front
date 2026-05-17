const axios = require('axios');
const asyncHandler = require('../utils/asyncHandler');
const AppError = require('../utils/AppError');
const Message = require('../repositories/Message');
const Contact = require('../repositories/contact');
const AutoReply = require('../repositories/AutoReply');
const CampaignMessageStatus = require('../repositories/CampaignMessageStatus');
const Flow = require('../repositories/Flow');
const { resolveAutoReplyRule, resolveReplyDelayMs } = require('../middleware/autoReply');
const { processIncomingMessageFlow } = require('../services/flowEngineService');
const { uploadBufferToCloudinary } = require('../services/whatsappMediaService');
const { validateWhatsAppConfig, classifyWhatsAppApiError } = require('../services/whatsappHealthService');

const normalizePhone = (value) => String(value || '').replace(/\D/g, '');
const graphVersion = process.env.WHATSAPP_API_VERSION || 'v19.0';

const ensureConfig = () => {
  const config = validateWhatsAppConfig();
  if (!config.ok) throw new AppError('Missing WhatsApp configuration', 400);
  return config;
};

const apiRequest = async (payload) => {
  const { accessToken, phoneNumberId } = ensureConfig();
  return axios.post(`https://graph.facebook.com/${graphVersion}/${phoneNumberId}/messages`, payload, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    timeout: 15000,
  });
};

const parseApiError = (error) => {
  const normalized = classifyWhatsAppApiError(error);
  return new AppError(normalized.message || 'WhatsApp request failed', normalized.code === 'TOKEN_EXPIRED' ? 401 : 502);
};

const upsertContact = async ({ phone, name = '', message = '', timestamp = new Date() }) => {
  const cleanPhone = normalizePhone(phone);
  if (!cleanPhone) return;

  await Contact.findOneAndUpdate(
    { phone: cleanPhone },
    {
      $setOnInsert: { phone: cleanPhone, name, tags: [], customFields: {}, assignedAgent: '' },
      $set: {
        lastMessage: message,
        lastSeen: timestamp,
        'conversation.lastCustomerMessageAt': timestamp,
        'conversation.windowOpen': true,
      },
    },
    { upsert: true }
  );
};

const saveMessage = async (payload) => {
  if (payload.messageId) {
    const exists = await Message.findOne({ messageId: payload.messageId }).lean();
    if (exists) return exists;
  }
  return Message.create(payload);
};

const sendStoredText = async ({ to, body, direction = 'outgoing' }) => {
  try {
    const response = await apiRequest({ messaging_product: 'whatsapp', to, type: 'text', text: { body } });
    const messageId = response?.data?.messages?.[0]?.id || '';
    await saveMessage({ fromMe: true, direction, type: 'text', to, from: process.env.WHATSAPP_PHONE_NUMBER || '', body, message: body, text: body, status: 'sent', timestamp: new Date(), messageId });
    await upsertContact({ phone: to, message: body, timestamp: new Date() });
    return response.data;
  } catch (error) {
    throw parseApiError(error);
  }
};

const exchangeMetaToken = asyncHandler(async (_req, res) => {
  return res.json({ success: true, message: 'Embedded signup exchange is not required in the minimal build.' });
});

const manualConnect = asyncHandler(async (_req, res) => {
  return res.json({ success: true, message: 'Manual connect is not required in the minimal build. Use environment variables instead.' });
});

const listAccounts = asyncHandler(async (_req, res) => {
  const config = validateWhatsAppConfig();
  const connected = config.ok;

  return res.json({
    success: true,
    status: connected ? 'connected' : 'disconnected',
    data: [
      {
        id: process.env.WHATSAPP_PHONE_NUMBER_ID || 'default',
        status: connected ? 'connected' : 'disconnected',
        displayName: process.env.WHATSAPP_DISPLAY_NAME || 'Default WhatsApp Account',
        phoneNumberId: process.env.WHATSAPP_PHONE_NUMBER_ID || '',
      },
    ],
  });
});

const deleteAccount = asyncHandler(async (_req, res) => {
  return res.json({ success: true, message: 'Nothing to delete in the minimal build.' });
});

const sendText = asyncHandler(async (req, res) => {
  const to = normalizePhone(req.body?.to);
  const body = String(req.body?.body || '').trim();
  if (!to || !body) throw new AppError('Recipient and message body are required', 400);

  const data = await sendStoredText({ to, body });
  return res.json({ success: true, data });
});

const sendTemplate = asyncHandler(async (req, res) => {
  const to = normalizePhone(req.body?.to);
  const templateName = String(req.body?.template_name || req.body?.templateName || '').trim();
  const language = String(req.body?.language || 'en_US').trim();
  const components = Array.isArray(req.body?.components) ? req.body.components : [];
  if (!to || !templateName) throw new AppError('Recipient and template name are required', 400);

  try {
    const response = await apiRequest({
      messaging_product: 'whatsapp',
      to,
      type: 'template',
      template: { name: templateName, language: { code: language }, components },
    });

    const messageId = response?.data?.messages?.[0]?.id || '';
    await saveMessage({ fromMe: true, direction: 'outgoing', type: 'template', to, from: process.env.WHATSAPP_PHONE_NUMBER || '', body: templateName, message: templateName, text: templateName, status: 'sent', timestamp: new Date(), messageId });
    await upsertContact({ phone: to, message: `Template: ${templateName}`, timestamp: new Date() });
    return res.json({ success: true, data: response.data });
  } catch (error) {
    throw parseApiError(error);
  }
});

const sendMedia = asyncHandler(async (req, res) => {
  const to = normalizePhone(req.body?.to);
  const type = String(req.body?.type || 'document').toLowerCase();
  const caption = String(req.body?.caption || '').trim();
  const file = req.file;
  if (!to || !file) throw new AppError('Recipient and file are required', 400);

  const uploadedUrl = await uploadBufferToCloudinary({ buffer: file.buffer, filename: file.originalname, mimeType: file.mimetype, resourceType: type === 'image' ? 'image' : type === 'video' ? 'video' : 'raw' });

  try {
    const response = await apiRequest({
      messaging_product: 'whatsapp',
      to,
      type,
      [type]: {
        link: uploadedUrl,
        caption,
        filename: file.originalname,
      },
    });

    const messageId = response?.data?.messages?.[0]?.id || '';
    await saveMessage({ fromMe: true, direction: 'outgoing', type, to, from: process.env.WHATSAPP_PHONE_NUMBER || '', body: caption || uploadedUrl, message: caption || uploadedUrl, text: caption, mediaUrl: uploadedUrl, filename: file.originalname, mimeType: file.mimetype, status: 'sent', timestamp: new Date(), messageId });
    await upsertContact({ phone: to, message: caption || file.originalname, timestamp: new Date() });
    return res.json({ success: true, data: response.data, mediaUrl: uploadedUrl });
  } catch (error) {
    throw parseApiError(error);
  }
});

const sendMessage = sendText;

const normalizeRule = (rule = {}) => {
  const replyType = String(rule?.replyType || 'text').trim();

  const normalizedMatchTypeRaw = String(rule?.matchType || 'contains').trim();

  const matchType =
    normalizedMatchTypeRaw === 'startsWith'
      ? 'starts_with'
      : normalizedMatchTypeRaw;

  const reply =
    replyType === 'template'
      ? String(rule?.templateName || rule?.reply || '').trim()
      : String(rule?.replyText || rule?.reply || '').trim();

  const isActive =
    typeof rule?.isActive === 'boolean'
      ? rule.isActive
      : typeof rule?.active === 'boolean'
      ? rule.active
      : true;

  return {
    keyword: String(rule?.keyword || '').trim().toLowerCase(),
    matchType,
    replyType,
    reply,
    templateLanguage: String(rule?.templateLanguage || 'en_US').trim(),
    isActive,
    delaySeconds:
      rule?.delaySeconds === '' || rule?.delaySeconds == null
        ? null
        : Number(rule.delaySeconds),
  };
};

const createAutoReplyRule = asyncHandler(async (req, res) => {
  const payload = normalizeRule(req.body || {});
  if (!payload.keyword || !payload.reply) throw new AppError('Keyword and reply are required', 400);
  const rule = await AutoReply.create(payload);
  return res.status(201).json({ success: true, data: rule });
});

const getAutoReplyRules = asyncHandler(async (_req, res) => {
  const rules = await AutoReply.find({}).sort({ createdAt: -1 }).lean();
  return res.json({ success: true, data: rules });
});

const updateAutoReplyRule = asyncHandler(async (req, res) => {
  const rule = await AutoReply.findByIdAndUpdate(req.params.id, normalizeRule(req.body || {}), { new: true, runValidators: true }).lean();
  if (!rule) throw new AppError('Auto-reply rule not found', 404);
  return res.json({ success: true, data: rule });
});

const deleteAutoReplyRule = asyncHandler(async (req, res) => {
  const rule = await AutoReply.findByIdAndDelete(req.params.id).lean();
  if (!rule) throw new AppError('Auto-reply rule not found', 404);
  return res.json({ success: true, data: rule });
});

const toggleAutoReplyRule = asyncHandler(async (req, res) => {
  const rule = await AutoReply.findById(req.params.id);
  if (!rule) throw new AppError('Auto-reply rule not found', 404);
  rule.isActive = !rule.isActive;
  await rule.save();
  return res.json({ success: true, data: rule.toObject() });
});

const getTemplates = asyncHandler(async (_req, res) => {
  const { accessToken, businessAccountId } = ensureConfig();
  try {
    const response = await axios.get(`https://graph.facebook.com/${graphVersion}/${businessAccountId}/message_templates`, {
      headers: { Authorization: `Bearer ${accessToken}` },
      timeout: 15000,
    });
    return res.json({ success: true, data: response.data?.data || [] });
  } catch (error) {
    throw parseApiError(error);
  }
});

const getMessages = asyncHandler(async (_req, res) => {
  const messages = await Message.find({}).sort({ timestamp: 1, createdAt: 1 }).lean();
  return res.json({ success: true, data: messages });
});

const getAnalytics = asyncHandler(async (_req, res) => {
  const [messages, statuses, rules, flows] = await Promise.all([
    Message.countDocuments({}),
    CampaignMessageStatus.countDocuments({}),
    AutoReply.countDocuments({ isActive: true }),
    Flow.countDocuments({ isActive: true }),
  ]);

  return res.json({ success: true, data: { messages, statuses, activeAutoReplies: rules, activeFlows: flows } });
});

const verifyWebhook = asyncHandler(async (req, res) => {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];

  if (mode === 'subscribe' && token === process.env.WHATSAPP_VERIFY_TOKEN) {
    return res.status(200).send(challenge);
  }

  return res.sendStatus(403);
});

const receiveWebhook = asyncHandler(async (req, res) => {
  const entries = Array.isArray(req.body?.entry) ? req.body.entry : [];

  for (const entry of entries) {
    const changes = Array.isArray(entry?.changes) ? entry.changes : [];

    for (const change of changes) {
      const value = change?.value || {};
      const contacts = Array.isArray(value?.contacts) ? value.contacts : [];
      const messages = Array.isArray(value?.messages) ? value.messages : [];
      const statuses = Array.isArray(value?.statuses) ? value.statuses : [];

      for (const status of statuses) {
        await CampaignMessageStatus.updateOne(
          { messageId: status.id, status: status.status },
          { $set: { messageId: status.id, status: status.status, timestamp: new Date(Number(status.timestamp || Date.now()) * 1000) } },
          { upsert: true }
        );
      }

      for (const incoming of messages) {
        const from = normalizePhone(incoming?.from);
        const contactName = contacts.find((item) => normalizePhone(item?.wa_id) === from)?.profile?.name || '';
        const timestamp = new Date(Number(incoming?.timestamp || Date.now()) * 1000);
        const type = String(incoming?.type || 'text').toLowerCase();
        const textBody = type === 'text' ? String(incoming?.text?.body || '') : String(incoming?.[type]?.caption || incoming?.[type]?.filename || type);

        await upsertContact({ phone: from, name: contactName, message: textBody, timestamp });
        await saveMessage({ fromMe: false, direction: 'incoming', type, from, to: process.env.WHATSAPP_PHONE_NUMBER || '', body: textBody, message: textBody, text: textBody, mediaId: incoming?.[type]?.id || '', filename: incoming?.document?.filename || '', mimeType: incoming?.[type]?.mime_type || '', timestamp, messageId: incoming?.id || '' });

        const matchedRule = await resolveAutoReplyRule(textBody);
        const matchedFlowResponse = await processIncomingMessageFlow({ from, message: textBody, profileName: contactName });

        if (matchedFlowResponse?.replies?.length) {
          for (const reply of matchedFlowResponse.replies) {
            if (reply.type === 'text' && reply.message) {
              await sendStoredText({ to: from, body: reply.message, direction: 'flow' });
            }
          }
        } else if (matchedRule?.replyType === 'text' && matchedRule?.reply) {
          const delayMs = resolveReplyDelayMs(matchedRule?.delaySeconds);
          if (delayMs > 0) await new Promise((resolve) => setTimeout(resolve, delayMs));
          await sendStoredText({ to: from, body: matchedRule.reply, direction: 'auto_reply' });
        } else if (matchedRule?.replyType === 'template' && matchedRule?.reply) {
          await apiRequest({
            messaging_product: 'whatsapp',
            to: from,
            type: 'template',
            template: { name: matchedRule.reply, language: { code: matchedRule.templateLanguage || 'en_US' } },
          });
        }
      }
    }
  }

  return res.sendStatus(200);
});

module.exports = {
  exchangeMetaToken,
  manualConnect,
  listAccounts,
  deleteAccount,
  sendText,
  sendTemplate,
  sendMedia,
  sendMessage,
  createAutoReplyRule,
  updateAutoReplyRule,
  deleteAutoReplyRule,
  toggleAutoReplyRule,
  getTemplates,
  verifyWebhook,
  getAutoReplyRules,
  receiveWebhook,
  getMessages,
  getAnalytics,
};
