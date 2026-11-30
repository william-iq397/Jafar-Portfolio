import React, { useState } from 'react';
import { Pencil, Plus, Trash2, X } from 'lucide-react';
import { MediaUploadButton } from '../../components/admin/MediaUploadButton';
import { SafeImage } from '../../components/common/SafeMedia';
import { usePageMetadata } from '../../context/PortfolioContext';
import { deletePortfolioDocument, saveCertification } from '../../services/firestoreService';
import type { Certification } from '../../types/portfolio';
import { isSafeMediaOrWebUrl } from '../../utils/validation';
import { useAdminData } from './AdminDataContext';

const EMPTY_CERT: Omit<Certification, 'id'> = {
  title: '',
  issuingOrganization: '',
  issueDate: '',
  credentialUrl: '',
  imageUrl: '',
  order: 1,
};

export function AdminCertificationsPage() {
  const { bundle, refreshAdminData, showToast, requestConfirm } = useAdminData();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<Omit<Certification, 'id'>>(EMPTY_CERT);
  const [saving, setSaving] = useState(false);

  usePageMetadata('Certifications Management — Portfolio Admin');

  const openCreate = () => {
    setEditingId(null);
    setForm({ ...EMPTY_CERT, order: bundle.certifications.length + 1 });
    setDrawerOpen(true);
  };

  const openEdit = (item: Certification) => {
    setEditingId(item.id);
    const { id: _id, ...rest } = item;
    setForm(rest);
    setDrawerOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim() || !form.issuingOrganization.trim() || !form.issueDate.trim()) {
      showToast('Title, organization, and issue date are required.', 'error');
      return;
    }
    if (!isSafeMediaOrWebUrl(form.credentialUrl) || !isSafeMediaOrWebUrl(form.imageUrl)) {
      showToast('Credential or image URL is invalid.', 'error');
      return;
    }
    setSaving(true);
    try {
      await saveCertification(form, editingId || undefined);
      await refreshAdminData();
      setDrawerOpen(false);
      showToast(editingId ? 'Certification updated.' : 'Certification added.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save certification.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (item: Certification) => {
    requestConfirm({
      title: `Delete ${item.title}?`,
      message: 'Removes this certification from Firestore.',
      confirmLabel: 'Delete Certification',
      onConfirm: async () => {
        await deletePortfolioDocument('certifications', item.id);
        await refreshAdminData();
        showToast('Certification deleted.');
      },
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-white">Certifications</h1>
          <p className="text-sm text-zinc-400 mt-1">Manage verified credentials and certificates.</p>
        </div>
        <button type="button" onClick={openCreate} className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-zinc-100 text-zinc-950 text-xs font-medium hover:bg-white">
          <Plus className="w-4 h-4" />
          <span>Add Certification</span>
        </button>
      </div>

      <div className="rounded-2xl border border-zinc-800 bg-[#0d0f17] overflow-hidden">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-zinc-800 text-[11px] font-mono text-zinc-500 uppercase">
              <th className="py-3.5 px-4">Certification</th>
              <th className="py-3.5 px-4">Issued</th>
              <th className="py-3.5 px-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-800/80 text-sm">
            {bundle.certifications.length === 0 ? (
              <tr><td colSpan={3} className="py-10 text-center text-zinc-500">No certifications yet.</td></tr>
            ) : (
              bundle.certifications.map((cert) => (
                <tr key={cert.id} className="hover:bg-white/[0.02]">
                  <td className="py-3.5 px-4">
                    <p className="font-medium text-white">{cert.title}</p>
                    <p className="text-xs text-zinc-400">{cert.issuingOrganization}</p>
                  </td>
                  <td className="py-3.5 px-4 font-mono text-xs text-zinc-400 tabular-nums">{cert.issueDate}</td>
                  <td className="py-3.5 px-4 text-right">
                    <div className="inline-flex items-center gap-2">
                      <button type="button" onClick={() => openEdit(cert)} className="p-2 rounded-lg border border-zinc-800 text-zinc-300 hover:text-white"><Pencil className="w-3.5 h-3.5" /></button>
                      <button type="button" onClick={() => handleDelete(cert)} className="p-2 rounded-lg border border-zinc-800 text-rose-400 hover:bg-rose-500/10"><Trash2 className="w-3.5 h-3.5" /></button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {drawerOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <div className="max-w-lg w-full rounded-2xl border border-zinc-800 bg-[#0d0f17] p-6 sm:p-8">
            <div className="flex items-center justify-between mb-6">
              <h2 className="font-display text-xl font-semibold text-white">{editingId ? 'Edit Certification' : 'Add Certification'}</h2>
              <button type="button" onClick={() => setDrawerOpen(false)} className="p-2 text-zinc-400 hover:text-white"><X className="w-4 h-4" /></button>
            </div>
            <form onSubmit={handleSave} className="space-y-4">
              <div>
                <label className="block text-xs font-mono text-zinc-400 mb-1.5">Certification Title *</label>
                <input type="text" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-800 bg-[#07080c] text-sm text-white" />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-mono text-zinc-400 mb-1.5">Issuing Organization *</label>
                  <input type="text" required value={form.issuingOrganization} onChange={(e) => setForm({ ...form, issuingOrganization: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-800 bg-[#07080c] text-sm text-white" />
                </div>
                <div>
                  <label className="block text-xs font-mono text-zinc-400 mb-1.5">Issue Date *</label>
                  <input type="text" required placeholder="2024-08" value={form.issueDate} onChange={(e) => setForm({ ...form, issueDate: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-800 bg-[#07080c] text-sm text-white" />
                </div>
              </div>
              <div>
                <label className="block text-xs font-mono text-zinc-400 mb-1.5">Credential URL</label>
                <input type="text" value={form.credentialUrl} onChange={(e) => setForm({ ...form, credentialUrl: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-800 bg-[#07080c] text-sm text-white" />
              </div>
              <div>
                <label className="block text-xs font-mono text-zinc-400 mb-1.5">Certificate Image URL</label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={form.imageUrl}
                    onChange={(e) => setForm({ ...form, imageUrl: e.target.value })}
                    placeholder="https://... or upload an image"
                    className="flex-1 px-3.5 py-2.5 rounded-xl border border-zinc-800 bg-[#07080c] text-sm text-white"
                  />
                  <MediaUploadButton
                    kind="image"
                    label="Upload Image"
                    onUploaded={([url]) => {
                      if (url) {
                        setForm((prev) => ({ ...prev, imageUrl: url }));
                        showToast('Certificate image uploaded.');
                      }
                    }}
                    onError={(msg) => showToast(msg, 'error')}
                  />
                </div>
              </div>
              {form.imageUrl && (
                <div className="h-24 w-44 rounded-xl overflow-hidden border border-zinc-800">
                  <SafeImage src={form.imageUrl} alt="Certificate preview" className="w-full h-full object-cover" />
                </div>
              )}
              <div className="pt-4 border-t border-zinc-800 flex justify-end gap-3">
                <button type="button" onClick={() => setDrawerOpen(false)} className="px-4 py-2 rounded-xl border border-zinc-700 text-xs font-medium text-zinc-300">Cancel</button>
                <button type="submit" disabled={saving} className="px-5 py-2 rounded-xl bg-zinc-100 text-zinc-950 text-xs font-medium hover:bg-white disabled:opacity-50">{saving ? 'Saving...' : 'Save Certification'}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
