import { useEffect, useMemo, useState } from 'react';
import client from '../../apiClient';

const DEFAULT_FORM = {
  keyword: '',
  matchType: 'exact',
  replyType: 'text',
  replyText: '',
  templateName: '',
  templateLanguage: 'en_US',
  active: true,
  delaySeconds: 1,
};

const getTemplateBodyText = (template) => {
  const components = Array.isArray(template?.components) ? template.components : [];
  const bodyComponent = components.find(
    (component) => String(component?.type || '').toUpperCase() === 'BODY'
  );
  return bodyComponent?.text || '';
};

const normalizeIncomingRule = (rule = {}) => ({
  _id: rule?._id || '',
  keyword: rule?.keyword || '',
  matchType: rule?.matchType || 'exact',
  replyType: rule?.replyType || 'text',
  replyText: rule?.replyText || rule?.reply || '',
  templateName: rule?.templateName || '',
  templateLanguage: rule?.templateLanguage || 'en_US',
  active:
    typeof rule?.active === 'boolean'
      ? rule.active
      : typeof rule?.isActive === 'boolean'
      ? rule.isActive
      : true,
  delaySeconds:
    typeof rule?.delaySeconds === 'number'
      ? rule.delaySeconds
      : Number(rule?.delaySeconds || 1),
});

export default function AutoReplyManagementPanel() {
  const [form, setForm] = useState(DEFAULT_FORM);
  const [rules, setRules] = useState([]);
  const [templates, setTemplates] = useState([]);
  const [loadingTemplates, setLoadingTemplates] = useState(false);
  const [loadingRules, setLoadingRules] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editingRuleId, setEditingRuleId] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const filteredTemplates = useMemo(() => {
    return templates.filter((tpl) => {
      const bodyText = getTemplateBodyText(tpl);
      return !String(bodyText).includes('{{');
    });
  }, [templates]);

  const resetForm = () => {
    setForm(DEFAULT_FORM);
    setEditingRuleId('');
  };

  const loadTemplates = async () => {
    try {
      setLoadingTemplates(true);
      const res = await client.get('/api/whatsapp/templates');
      const list = Array.isArray(res?.data?.data) ? res.data.data : [];
      setTemplates(list);
    } catch (err) {
      console.error('Failed to load templates', err);
      setTemplates([]);
    } finally {
      setLoadingTemplates(false);
    }
  };

  const loadRules = async () => {
    try {
      setLoadingRules(true);
      const res = await client.get('/api/whatsapp/auto-replies');
      const list = Array.isArray(res?.data?.data) ? res.data.data : [];
      setRules(list.map(normalizeIncomingRule));
    } catch (err) {
      console.error('Failed to load auto replies', err);
      setRules([]);
    } finally {
      setLoadingRules(false);
    }
  };

  useEffect(() => {
    loadTemplates();
    loadRules();
  }, []);

  const handleChange = (event) => {
    const { name, value, type, checked } = event.target;

    setForm((prev) => ({
      ...prev,
      [name]:
        type === 'checkbox'
          ? checked
          : name === 'delaySeconds'
          ? Number(value)
          : value,
    }));
  };

  const handleEdit = (rule) => {
    setError('');
    setSuccess('');
    setEditingRuleId(rule._id);
    setForm({
      keyword: rule.keyword || '',
      matchType: rule.matchType || 'exact',
      replyType: rule.replyType || 'text',
      replyText: rule.replyText || '',
      templateName: rule.templateName || '',
      templateLanguage: rule.templateLanguage || 'en_US',
      active: typeof rule.active === 'boolean' ? rule.active : true,
      delaySeconds:
        typeof rule.delaySeconds === 'number'
          ? rule.delaySeconds
          : Number(rule.delaySeconds || 1),
    });
  };

  const handleDelete = async (ruleId) => {
    try {
      setError('');
      setSuccess('');
      await client.delete(`/api/whatsapp/auto-replies/${ruleId}`);
      setSuccess('Auto reply deleted successfully.');
      await loadRules();

      if (editingRuleId === ruleId) {
        resetForm();
      }
    } catch (err) {
      console.error('Failed to delete auto reply', err);
      setError(err?.response?.data?.message || 'Failed to delete auto reply.');
    }
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');
    setSuccess('');

    if (!form.keyword.trim()) {
      setError('Keyword is required.');
      return;
    }

    if (form.replyType === 'text' && !form.replyText.trim()) {
      setError('Reply text is required for text reply type.');
      return;
    }

    if (form.replyType === 'template' && !form.templateName.trim()) {
      setError('Please select a template.');
      return;
    }

    const payload = {
      keyword: form.keyword.trim(),
      matchType: form.matchType,
      replyType: form.replyType,
      replyText: form.replyType === 'text' ? form.replyText.trim() : '',
      templateName: form.replyType === 'template' ? form.templateName : '',
      templateLanguage: form.templateLanguage || 'en_US',
      active: form.active,
      isActive: form.active,
      delaySeconds: Number(form.delaySeconds || 1),
    };

    try {
      setSaving(true);

      if (editingRuleId) {
        await client.put(`/api/whatsapp/auto-replies/${editingRuleId}`, payload);
        setSuccess('Auto reply updated successfully.');
      } else {
        await client.post('/api/whatsapp/auto-replies', payload);
        setSuccess('Auto reply created successfully.');
      }

      resetForm();
      await loadRules();
    } catch (err) {
      console.error('Failed to save auto reply', err);
      setError(err?.response?.data?.message || 'Failed to save auto reply.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm">
      <div className="mb-4">
        <h2 className="text-xl font-semibold">Auto Reply Management</h2>
        <p className="text-sm text-gray-500">
          Create keyword-based WhatsApp auto replies using text or approved templates.
        </p>
      </div>

      {error ? (
        <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </div>
      ) : null}

      {success ? (
        <div className="mb-4 rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-700">
          {success}
        </div>
      ) : null}

      <form onSubmit={handleSubmit} className="grid gap-4 md:grid-cols-2">
        <div>
          <label className="mb-1 block text-sm font-medium text-gray-700">Keyword</label>
          <input
            type="text"
            name="keyword"
            value={form.keyword}
            onChange={handleChange}
            placeholder="Enter keyword"
            className="w-full rounded-lg border border-gray-300 px-3 py-2 outline-none focus:border-blue-500"
          />
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium text-gray-700">Match Type</label>
          <select
            name="matchType"
            value={form.matchType}
            onChange={handleChange}
            className="w-full rounded-lg border border-gray-300 px-3 py-2 outline-none focus:border-blue-500"
          >
            <option value="exact">Exact</option>
            <option value="contains">Contains</option>
            <option value="startsWith">Starts With</option>
          </select>
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium text-gray-700">Reply Type</label>
          <select
            name="replyType"
            value={form.replyType}
            onChange={handleChange}
            className="w-full rounded-lg border border-gray-300 px-3 py-2 outline-none focus:border-blue-500"
          >
            <option value="text">Text</option>
            <option value="template">Template</option>
          </select>
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium text-gray-700">
            Delay Seconds
          </label>
          <input
            type="number"
            min="0"
            name="delaySeconds"
            value={form.delaySeconds}
            onChange={handleChange}
            className="w-full rounded-lg border border-gray-300 px-3 py-2 outline-none focus:border-blue-500"
          />
        </div>

        {form.replyType === 'text' ? (
          <div className="md:col-span-2">
            <label className="mb-1 block text-sm font-medium text-gray-700">Reply Text</label>
            <textarea
              name="replyText"
              rows="4"
              value={form.replyText}
              onChange={handleChange}
              placeholder="Enter auto reply message"
              className="w-full rounded-lg border border-gray-300 px-3 py-2 outline-none focus:border-blue-500"
            />
          </div>
        ) : (
          <>
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">Template</label>
              <select
                name="templateName"
                value={form.templateName}
                onChange={handleChange}
                className="w-full rounded-lg border border-gray-300 px-3 py-2 outline-none focus:border-blue-500"
              >
                <option value="">
                  {loadingTemplates ? 'Loading templates...' : 'Select template'}
                </option>
                {filteredTemplates.map((template) => (
                  <option key={template.name} value={template.name}>
                    {template.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">Language</label>
              <input
                type="text"
                name="templateLanguage"
                value={form.templateLanguage}
                onChange={handleChange}
                placeholder="en_US"
                className="w-full rounded-lg border border-gray-300 px-3 py-2 outline-none focus:border-blue-500"
              />
            </div>
          </>
        )}

        <div className="flex items-center gap-2 md:col-span-2">
          <input
            id="active"
            type="checkbox"
            name="active"
            checked={form.active}
            onChange={handleChange}
          />
          <label htmlFor="active" className="text-sm font-medium text-gray-700">
            Active
          </label>
        </div>

        <div className="flex gap-3 md:col-span-2">
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {saving ? 'Saving...' : editingRuleId ? 'Update Auto Reply' : 'Create Auto Reply'}
          </button>

          {editingRuleId ? (
            <button
              type="button"
              onClick={resetForm}
              className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
            >
              Cancel Edit
            </button>
          ) : null}
        </div>
      </form>

      <div className="mt-8">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-lg font-semibold">Existing Auto Replies</h3>
          {loadingRules ? <span className="text-sm text-gray-500">Loading...</span> : null}
        </div>

        {!rules.length ? (
          <div className="rounded-lg border border-dashed border-gray-300 p-4 text-sm text-gray-500">
            No auto reply rules found.
          </div>
        ) : (
          <div className="space-y-3">
            {rules.map((rule) => (
              <div
                key={rule._id}
                className="rounded-xl border border-gray-200 p-4 shadow-sm"
              >
                <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <h4 className="font-semibold text-gray-900">{rule.keyword}</h4>
                      <span
                        className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                          rule.active
                            ? 'bg-green-100 text-green-700'
                            : 'bg-gray-100 text-gray-600'
                        }`}
                      >
                        {rule.active ? 'Active' : 'Inactive'}
                      </span>
                    </div>

                    <p className="text-sm text-gray-600">
                      Match: <span className="font-medium">{rule.matchType}</span>
                    </p>

                    <p className="text-sm text-gray-600">
                      Reply Type: <span className="font-medium">{rule.replyType}</span>
                    </p>

                    {rule.replyType === 'text' ? (
                      <p className="text-sm text-gray-600">
                        Reply: <span className="font-medium">{rule.replyText || '-'}</span>
                      </p>
                    ) : (
                      <p className="text-sm text-gray-600">
                        Template:{' '}
                        <span className="font-medium">
                          {rule.templateName || '-'} ({rule.templateLanguage || 'en_US'})
                        </span>
                      </p>
                    )}

                    <p className="text-sm text-gray-600">
                      Delay: <span className="font-medium">{rule.delaySeconds}s</span>
                    </p>
                  </div>

                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => handleEdit(rule)}
                      className="rounded-lg border border-blue-200 px-3 py-1.5 text-sm font-medium text-blue-700 hover:bg-blue-50"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(rule._id)}
                      className="rounded-lg border border-red-200 px-3 py-1.5 text-sm font-medium text-red-700 hover:bg-red-50"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}