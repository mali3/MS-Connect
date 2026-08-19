import React, { useState } from 'react';
import { ResourceType, Resource, SubmissionStatus } from '../types';
import { StorageService } from '../services/storage';

const US_STATES = [
  'AL - Alabama', 'AK - Alaska', 'AZ - Arizona', 'AR - Arkansas', 'CA - California',
  'CO - Colorado', 'CT - Connecticut', 'DE - Delaware', 'FL - Florida', 'GA - Georgia',
  'HI - Hawaii', 'ID - Idaho', 'IL - Illinois', 'IN - Indiana', 'IA - Iowa',
  'KS - Kansas', 'KY - Kentucky', 'LA - Louisiana', 'ME - Maine', 'MD - Maryland',
  'MA - Massachusetts', 'MI - Michigan', 'MN - Minnesota', 'MS - Mississippi', 'MO - Missouri',
  'MT - Montana', 'NE - Nebraska', 'NV - Nevada', 'NH - New Hampshire', 'NJ - New Jersey',
  'NM - New Mexico', 'NY - New York', 'NC - North Carolina', 'ND - North Dakota', 'OH - Ohio',
  'OK - Oklahoma', 'OR - Oregon', 'PA - Pennsylvania', 'RI - Rhode Island', 'SC - South Carolina',
  'SD - South Dakota', 'TN - Tennessee', 'TX - Texas', 'UT - Utah', 'VT - Vermont',
  'VA - Virginia', 'WA - Washington', 'WV - West Virginia', 'WI - Wisconsin', 'WY - Wyoming'
];

const SubmissionForm: React.FC = () => {
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    address: '',
    city: '',
    state: '',
    zip: '',
    type: ResourceType.SPECIALIST,
    description: '',
    phone: '',
  });
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const newResource: Resource = {
      ...formData,
      id: Date.now().toString(),
      lat: 44.3148, // Default to center for demo, admin would adjust real coords
      lng: -85.6024,
      status: SubmissionStatus.PENDING,
      imageUrl: `https://picsum.photos/200/200?random=${Date.now()}`
    };
    StorageService.saveResource(newResource);

    const emailSubjectText = `MS Connect New Registration: ${formData.name}`;
    const emailBodyText = `New Registration Submission:\n\nClinic / Professional Name: ${formData.name}\nSubmitter Email: ${formData.email}\nCategory: ${formData.type}\nAddress: ${formData.address}\nCity: ${formData.city}\nState: ${formData.state}\nZipcode: ${formData.zip}\nPhone: ${formData.phone}\nDescription:\n${formData.description}`;

    // Send email via backend server API
    fetch('/api/send-email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        to: 'msorangeconnect@gmail.com',
        cc: formData.email,
        senderEmail: formData.email,
        subject: emailSubjectText,
        text: emailBodyText,
      }),
    }).catch(err => console.error('API send error:', err));

    // Send email to msorangeconnect@gmail.com AND submitter email via mailto
    const emailSubject = encodeURIComponent(emailSubjectText);
    const emailBody = encodeURIComponent(emailBodyText);
    const recipientList = formData.email ? `msorangeconnect@gmail.com,${encodeURIComponent(formData.email)}` : 'msorangeconnect@gmail.com';
    const ccParam = formData.email ? `&cc=${encodeURIComponent(formData.email)}` : '';
    window.location.href = `mailto:${recipientList}?subject=${emailSubject}&body=${emailBody}${ccParam}`;

    setSubmitted(true);
  };

  if (submitted) {
    return (
      <div className="bg-orange-50 border border-orange-200 p-8 rounded-xl text-center shadow-md">
        <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-orange-100 mb-4">
          <svg className="w-8 h-8 text-orange-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7"></path></svg>
        </div>
        <h3 className="text-xl font-bold text-orange-950 mb-2">Submission Received</h3>
        <p className="text-orange-900">Thank you! Your submission has been sent to the admin team for review.</p>
        <button 
            onClick={() => { setSubmitted(false); setFormData({ name: '', email: '', address: '', city: '', state: '', zip: '', type: ResourceType.SPECIALIST, description: '', phone: '' }); }}
            className="mt-6 px-6 py-2.5 bg-orange-600 text-white font-bold rounded-lg hover:bg-orange-700 transition shadow"
        >
            Submit Another
        </button>
      </div>
    );
  }

  return (
    <div className="bg-white/95 rounded-2xl shadow-xl border border-orange-200/80 p-6 md:p-8">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-semibold text-stone-700 mb-1">Clinic / Professional Name</label>
            <input required type="text" className="w-full border border-orange-200 rounded-lg px-3 py-2 bg-orange-50/30 focus:bg-white focus:border-orange-500 focus:ring-1 focus:ring-orange-500 outline-none transition" value={formData.name} onChange={e => setFormData({...formData, name: e.target.value})} />
          </div>
          <div>
            <label className="block text-sm font-semibold text-stone-700 mb-1">Your Email</label>
            <input required type="email" className="w-full border border-orange-200 rounded-lg px-3 py-2 bg-orange-50/30 focus:bg-white focus:border-orange-500 focus:ring-1 focus:ring-orange-500 outline-none transition" value={formData.email} onChange={e => setFormData({...formData, email: e.target.value})} placeholder="you@example.com" />
          </div>
        </div>

        <div>
          <label className="block text-sm font-semibold text-stone-700 mb-1">Category</label>
          <select className="w-full border border-orange-200 rounded-lg px-3 py-2 bg-orange-50/30 focus:bg-white focus:border-orange-500 focus:ring-1 focus:ring-orange-500 outline-none transition" value={formData.type} onChange={e => setFormData({...formData, type: e.target.value as ResourceType})}>
            {Object.values(ResourceType).filter(t => t !== ResourceType.NUTRITION).map(t => <option key={t} value={t}>{t}</option>)}
          </select>
        </div>

        <div>
           <label className="block text-sm font-semibold text-stone-700 mb-1">Address</label>
           <input required type="text" className="w-full border border-orange-200 rounded-lg px-3 py-2 bg-orange-50/30 focus:bg-white focus:border-orange-500 focus:ring-1 focus:ring-orange-500 outline-none transition" value={formData.address} onChange={e => setFormData({...formData, address: e.target.value})} />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
               <label className="block text-sm font-semibold text-stone-700 mb-1">City</label>
               <input required type="text" className="w-full border border-orange-200 rounded-lg px-3 py-2 bg-orange-50/30 focus:bg-white focus:border-orange-500 focus:ring-1 focus:ring-orange-500 outline-none transition" value={formData.city} onChange={e => setFormData({...formData, city: e.target.value})} />
            </div>
            <div>
               <label className="block text-sm font-semibold text-stone-700 mb-1">State</label>
               <select required className="w-full border border-orange-200 rounded-lg px-3 py-2 bg-orange-50/30 focus:bg-white focus:border-orange-500 focus:ring-1 focus:ring-orange-500 outline-none transition" value={formData.state} onChange={e => setFormData({...formData, state: e.target.value})}>
                 <option value="">-- Select State --</option>
                 {US_STATES.map(s => <option key={s} value={s}>{s}</option>)}
               </select>
            </div>
            <div>
               <label className="block text-sm font-semibold text-stone-700 mb-1">Zipcode</label>
               <input required type="text" maxLength={5} className="w-full border border-orange-200 rounded-lg px-3 py-2 bg-orange-50/30 focus:bg-white focus:border-orange-500 focus:ring-1 focus:ring-orange-500 outline-none transition" value={formData.zip} onChange={e => setFormData({...formData, zip: e.target.value})} />
            </div>
        </div>

        <div>
           <label className="block text-sm font-semibold text-stone-700 mb-1">Description</label>
           <textarea required rows={4} className="w-full border border-orange-200 rounded-lg px-3 py-2 bg-orange-50/30 focus:bg-white focus:border-orange-500 focus:ring-1 focus:ring-orange-500 outline-none transition" value={formData.description} onChange={e => setFormData({...formData, description: e.target.value})} />
        </div>

        <div className="pt-4">
            <button type="submit" className="w-full bg-stone-900 text-white font-bold py-3.5 rounded-xl hover:bg-orange-600 transition shadow-lg shadow-orange-200/50 uppercase tracking-wider text-xs">
                Submit for Approval
            </button>
        </div>
      </form>
    </div>
  );
};

export default SubmissionForm;