import React, { useState, useEffect, useMemo } from 'react';
import {
  AlertTriangle,
  UploadCloud,
  CheckCircle2,
  Clock,
  Check,
  Camera,
  ThumbsUp
} from 'lucide-react';
import { Product } from '../types';
import { STORES } from '../data/catalog';
import { supabase, isSupabaseConfigured } from '../lib/supabase';

interface DiscrepancyReport {
  id: string;
  productId: string;
  productName: string;
  storeId: string;
  storeName: string;
  province: string;
  catalogPrice: number;
  shelfPrice: number;
  reportedBy: string;
  date: string;
  status: 'pending' | 'verified' | 'rejected';
  votes: number;
  userVoted?: boolean;
  shelfPhotoUrl?: string | null;
}

interface PriceDiscrepancyReporterProps {
  products: Product[];
}

const SA_PROVINCES = [
  { value: 'Gauteng', label: 'Gauteng (GP)' },
  { value: 'Western Cape', label: 'Western Cape (WC)' },
  { value: 'KwaZulu-Natal', label: 'KwaZulu-Natal (KZN)' },
  { value: 'Eastern Cape', label: 'Eastern Cape (EC)' },
  { value: 'Free State', label: 'Free State (FS)' },
  { value: 'Mpumalanga', label: 'Mpumalanga (MP)' },
  { value: 'Limpopo', label: 'Limpopo (LP)' },
  { value: 'North West', label: 'North West (NW)' },
  { value: 'Northern Cape', label: 'Northern Cape (NC)' }
];

const MAX_PROOF_FILE_BYTES = 5 * 1024 * 1024; // 5MB

export default function PriceDiscrepancyReporter({ products }: PriceDiscrepancyReporterProps) {
  const [reports, setReports] = useState<DiscrepancyReport[]>([]);
  const [selectedProductId, setSelectedProductId] = useState('');
  const [selectedStoreId, setSelectedStoreId] = useState('checkers');
  const [shelfPrice, setShelfPrice] = useState('');
  const [province, setProvince] = useState('Gauteng');
  const [reporterName, setReporterName] = useState('Guest Explorer');
  const [dragActive, setDragActive] = useState(false);
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<'all' | 'verified' | 'cheaper' | 'overpriced'>('all');

  // Auto-populate reporter handle and province from active Supabase user session
  useEffect(() => {
    if (!isSupabaseConfigured) return;
    let isMounted = true;

    supabase.auth
      .getSession()
      .then(({ data: { session } }) => {
        if (!isMounted || !session?.user) return;
        const meta = session.user.user_metadata || {};
        const name =
          meta.displayName ||
          meta.full_name ||
          session.user.email?.split('@')[0] ||
          'SA Shopper';
        setReporterName(name);
        if (meta.province) {
          setProvince(meta.province);
        }
      })
      .catch(() => {
        // Silent fallback to Guest Explorer
      });

    return () => {
      isMounted = false;
    };
  }, []);

  // Load cached reports and hydrate live rows from public.price_discrepancies
  useEffect(() => {
    let isMounted = true;
    const saved = localStorage.getItem('sa_price_discrepancy_reports');
    if (saved) {
      try {
        setReports(JSON.parse(saved));
      } catch (e) {
        console.error('Failed to parse discrepancy reports:', e);
      }
    } else {
      const initial: DiscrepancyReport[] = [
        {
          id: 'rep-1',
          productId: 'prod-coffee-jacobs',
          productName: 'Jacobs Kronung Instant Coffee 200g',
          storeId: 'checkers',
          storeName: 'Checkers',
          province: 'Gauteng',
          catalogPrice: 149.99,
          shelfPrice: 134.99,
          reportedBy: 'Kabelo_ZA',
          date: new Date(Date.now() - 3 * 3600000).toISOString(),
          status: 'verified',
          votes: 14
        },
        {
          id: 'rep-2',
          productId: 'prod-milk-clover',
          productName: 'Clover Full Cream Fresh Milk 2L',
          storeId: 'woolworths',
          storeName: 'Woolworths',
          province: 'Western Cape',
          catalogPrice: 42.5,
          shelfPrice: 45.99,
          reportedBy: 'Sanele_WW',
          date: new Date(Date.now() - 14 * 3600000).toISOString(),
          status: 'verified',
          votes: 8
        },
        {
          id: 'rep-3',
          productId: 'prod-bread-sasko',
          productName: 'Sasko Premium White Bread 700g',
          storeId: 'pnp',
          storeName: 'Pick n Pay',
          province: 'KwaZulu-Natal',
          catalogPrice: 18.5,
          shelfPrice: 18.2,
          reportedBy: 'DevonP',
          date: new Date(Date.now() - 25 * 3600000).toISOString(),
          status: 'pending',
          votes: 2
        }
      ];
      setReports(initial);
      localStorage.setItem('sa_price_discrepancy_reports', JSON.stringify(initial));
    }

    if (!isSupabaseConfigured) return;

    const loadRemoteReports = async () => {
      try {
        const { data, error } = await supabase
          .from('price_discrepancies')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(25);

        if (!isMounted || error || !data || data.length === 0) return;

        const remoteReports: DiscrepancyReport[] = data.map((d: any) => {
          const matchedProd = products.find(p => p.id === d.product_id);
          const liveCatalogPrice =
            matchedProd?.prices.find(pr => pr.storeId === d.store_id)?.price ??
            Number(d.expected_price ?? d.reported_price);

          return {
            id: d.id,
            productId: d.product_id || '',
            productName: d.product_name,
            storeId: d.store_id,
            storeName: STORES.find(s => s.id === d.store_id)?.name || d.store_id,
            province: d.province || 'Gauteng',
            catalogPrice: Number(liveCatalogPrice),
            shelfPrice: Number(d.reported_price),
            reportedBy: d.reporter_handle || 'SA Shopper',
            date: d.created_at,
            status: (d.status as 'pending' | 'verified' | 'rejected') || 'pending',
            votes: Number(d.upvotes ?? 1),
            shelfPhotoUrl: d.shelf_photo_url || null
          };
        });

        setReports(prev => {
          const remoteIds = new Set(remoteReports.map(r => r.id));
          return [...remoteReports, ...prev.filter(p => !remoteIds.has(p.id))];
        });
      } catch {
        // Keep local reports when Supabase is unreachable
      }
    };

    loadRemoteReports();

    return () => {
      isMounted = false;
    };
  }, [products]);

  const saveReports = (updatedReports: DiscrepancyReport[]) => {
    setReports(updatedReports);
    localStorage.setItem('sa_price_discrepancy_reports', JSON.stringify(updatedReports));
  };

  const selectedProduct = products.find(p => p.id === selectedProductId);
  const currentCatalogPrice =
    selectedProduct?.prices.find(p => p.storeId === selectedStoreId)?.price || 0;

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setDragActive(true);
    } else if (e.type === 'dragleave') {
      setDragActive(false);
    }
  };

  const validateAndAttachFile = (file: File) => {
    if (!file.type.startsWith('image/')) {
      setErrorMsg('Please attach a valid PNG or JPG image file.');
      return;
    }
    if (file.size > MAX_PROOF_FILE_BYTES) {
      setErrorMsg('Proof image exceeds the 5MB limit. Please choose a smaller photo.');
      return;
    }
    setErrorMsg('');
    setUploadedFile(file);
    setUploadedFileName(file.name);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      validateAndAttachFile(e.dataTransfer.files[0]);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      validateAndAttachFile(e.target.files[0]);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    if (!selectedProductId) {
      setErrorMsg('Please select a catalog product first.');
      return;
    }

    const numericShelf = Number(shelfPrice);
    if (!shelfPrice || isNaN(numericShelf) || numericShelf <= 0) {
      setErrorMsg('Please enter a valid spotted shelf price in ZAR.');
      return;
    }

    setIsSubmitting(true);
    const selectedStore = STORES.find(s => s.id === selectedStoreId);
    let photoUrl: string | null = null;
    let persistedId = `rep-${Date.now()}`;

    try {
      if (isSupabaseConfigured) {
        let userId: string | null = null;
        try {
          const {
            data: { session }
          } = await supabase.auth.getSession();
          userId = session?.user?.id || null;
        } catch {
          userId = null;
        }

        // Attempt upload to Supabase Storage bucket if a file was attached
        if (uploadedFile) {
          try {
            const ext = uploadedFile.name.split('.').pop() || 'jpg';
            const filePath = `discrepancies/${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;
            const { error: uploadErr } = await supabase.storage
              .from('shelf-proofs')
              .upload(filePath, uploadedFile, { upsert: false });

            if (!uploadErr) {
              const { data: pubData } = supabase.storage
                .from('shelf-proofs')
                .getPublicUrl(filePath);
              photoUrl = pubData.publicUrl;
            }
          } catch (uploadException: any) {
            console.warn('Could not upload shelf proof photo:', uploadException?.message);
          }
        }

        // Persist directly to public.price_discrepancies and reuse DB UUID to prevent duplicates
        try {
          const { data: insertedRow, error: insertErr } = await supabase
            .from('price_discrepancies')
            .insert({
              user_id: userId,
              product_id: selectedProductId,
              product_name: selectedProduct?.name || 'Custom Product',
              store_id: selectedStoreId,
              reported_price: numericShelf,
              shelf_photo_url: photoUrl,
              status: 'pending'
            })
            .select('id')
            .maybeSingle();

          if (insertErr) {
            console.warn('Could not sync discrepancy report to Supabase:', insertErr.message);
          } else if (insertedRow?.id) {
            persistedId = insertedRow.id;
          }
        } catch (insertException: any) {
          console.warn('Could not sync discrepancy report to Supabase:', insertException?.message);
        }
      }

      const newReport: DiscrepancyReport = {
        id: persistedId,
        productId: selectedProductId,
        productName: selectedProduct?.name || 'Custom Product',
        storeId: selectedStoreId,
        storeName: selectedStore?.name || selectedStoreId,
        province,
        catalogPrice: currentCatalogPrice,
        shelfPrice: numericShelf,
        reportedBy: reporterName.trim() || 'Anonymous Explorer',
        date: new Date().toISOString(),
        status: 'pending',
        votes: 1,
        shelfPhotoUrl: photoUrl
      };

      const updated = [newReport, ...reports.filter(r => r.id !== persistedId)];
      saveReports(updated);

      setSelectedProductId('');
      setSearchQuery('');
      setShelfPrice('');
      setUploadedFile(null);
      setUploadedFileName(null);
      setSuccessMsg('Price report submitted! Fellow shoppers can now verify this shelf price.');
      setTimeout(() => setSuccessMsg(''), 5000);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleUpvote = (id: string) => {
    const updated = reports.map(r => {
      if (r.id === id) {
        if (r.userVoted) {
          return { ...r, votes: Math.max(0, r.votes - 1), userVoted: false };
        }
        return { ...r, votes: r.votes + 1, userVoted: true };
      }
      return r;
    });
    saveReports(updated);
  };

  const handleVerify = (id: string) => {
    const updated = reports.map(r =>
      r.id === id ? { ...r, status: 'verified' as const } : r
    );
    saveReports(updated);
  };

  const filteredSuggestions = useMemo(() => {
    const q = searchQuery.toLowerCase();
    return products
      .filter(
        p =>
          p.name.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q) ||
          (p.barcode && p.barcode.includes(q))
      )
      .slice(0, 6);
  }, [products, searchQuery]);

  const filteredReports = useMemo(() => {
    return reports.filter(rep => {
      if (activeFilter === 'verified') return rep.status === 'verified';
      if (activeFilter === 'cheaper') {
        return rep.catalogPrice > 0 && rep.shelfPrice < rep.catalogPrice - 0.005;
      }
      if (activeFilter === 'overpriced') {
        return rep.catalogPrice > 0 && rep.shelfPrice > rep.catalogPrice + 0.005;
      }
      return true;
    });
  }, [reports, activeFilter]);

  const timeSince = (dateString: string) => {
    const seconds = Math.floor((Date.now() - new Date(dateString).getTime()) / 1000);
    if (!Number.isFinite(seconds) || seconds < 60) return 'just now';
    const units: Array<[number, string, string]> = [
      [31536000, 'year', 'years'],
      [2592000, 'month', 'months'],
      [86400, 'day', 'days'],
      [3600, 'hour', 'hours'],
      [60, 'min', 'mins']
    ];
    for (const [secs, singular, plural] of units) {
      const count = Math.floor(seconds / secs);
      if (count >= 1) {
        return `${count} ${count === 1 ? singular : plural} ago`;
      }
    }
    return 'just now';
  };

  return (
    <div className="space-y-8 text-left">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 pb-6 border-b border-slate-200">
        <div>
          <h2 className="text-2xl font-black text-slate-900 uppercase">
            Live Price Verification Hub
          </h2>
          <p className="text-xs text-slate-500 font-medium mt-1">
            Spotted a different shelf price in-store? Report it to keep South African grocery prices accurate
          </p>
        </div>
      </div>

      {successMsg && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs p-4 rounded-2xl flex items-center gap-2.5 font-bold">
          <Check className="w-5 h-5 text-emerald-600 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div className="bg-rose-50 border border-rose-200 text-rose-800 text-xs p-4 rounded-2xl flex items-center gap-2.5 font-bold">
          <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left Column: Report Form */}
        <div className="lg:col-span-5 space-y-6">
          <div className="bg-white border border-slate-200 rounded-[28px] p-6 shadow-xs space-y-5">
            <div className="flex items-center gap-2">
              <Camera className="w-5 h-5 text-yellow-500" />
              <h3 className="text-sm font-black text-slate-900 uppercase">
                File Shelf Price Report
              </h3>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Product Lookup */}
              <div className="space-y-1.5 relative">
                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wide">
                  1. Select catalog item
                </label>
                <input
                  type="text"
                  placeholder="Type product name or barcode (e.g. Clover, Sasko)..."
                  value={searchQuery}
                  onChange={e => {
                    setSearchQuery(e.target.value);
                    if (selectedProductId) setSelectedProductId('');
                  }}
                  className="w-full px-3 py-2.5 bg-slate-50 rounded-xl border border-slate-200 focus:outline-none focus:border-yellow-400 text-xs font-semibold"
                />

                {searchQuery !== '' && !selectedProductId && (
                  <div className="absolute z-20 left-0 right-0 top-16 bg-white border border-slate-200 shadow-lg rounded-xl overflow-hidden p-1.5 space-y-1">
                    {filteredSuggestions.map(p => (
                      <div
                        key={p.id}
                        onClick={() => {
                          setSelectedProductId(p.id);
                          setSearchQuery(p.name);
                        }}
                        className="p-2.5 hover:bg-slate-50 rounded-lg cursor-pointer flex items-center gap-2.5 text-left transition-colors"
                      >
                        <img
                          src={p.imageUrl}
                          alt={p.name}
                          className="w-7 h-7 object-cover rounded bg-slate-50"
                        />
                        <div>
                          <span className="text-xs font-bold text-slate-800 block leading-none">
                            {p.name}
                          </span>
                          <span className="text-[9px] text-slate-400 font-bold block mt-0.5">
                            {p.unit} • {p.category}
                          </span>
                        </div>
                      </div>
                    ))}
                    {filteredSuggestions.length === 0 && (
                      <div className="p-3 text-center text-xs text-slate-400 font-bold">
                        No products found matching "{searchQuery}"
                      </div>
                    )}
                  </div>
                )}

                {selectedProduct && (
                  <div className="p-3 bg-[#FFE600]/10 rounded-xl border border-[#FFE600]/40 flex items-center gap-3">
                    <img
                      src={selectedProduct.imageUrl}
                      alt={selectedProduct.name}
                      className="w-9 h-9 object-cover rounded bg-white border border-[#FFE600]/20"
                    />
                    <div className="text-left leading-none">
                      <span className="text-xs font-bold text-slate-800 block">
                        {selectedProduct.name}
                      </span>
                      <span className="text-[9px] text-slate-500 font-bold block mt-1 uppercase tracking-wide">
                        {selectedProduct.unit} Selected
                      </span>
                    </div>
                  </div>
                )}
              </div>

              {/* Store & Province */}
              <div className="grid grid-cols-2 gap-3.5">
                <div className="space-y-1.5">
                  <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wide">
                    2. Supermarket
                  </label>
                  <select
                    value={selectedStoreId}
                    onChange={e => setSelectedStoreId(e.target.value)}
                    className="w-full px-3 py-2.5 bg-slate-50 rounded-xl border border-slate-200 focus:outline-none focus:border-yellow-400 text-xs font-bold text-slate-700 uppercase"
                  >
                    {STORES.map(s => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wide">
                    3. Province
                  </label>
                  <select
                    value={province}
                    onChange={e => setProvince(e.target.value)}
                    className="w-full px-3 py-2.5 bg-slate-50 rounded-xl border border-slate-200 focus:outline-none focus:border-yellow-400 text-xs font-bold text-slate-700 uppercase"
                  >
                    {SA_PROVINCES.map(p => (
                      <option key={p.value} value={p.value}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Catalog Price vs Shelf Price */}
              <div className="grid grid-cols-2 gap-3.5 pt-1">
                <div className="space-y-1.5 bg-slate-50 border border-slate-200/70 p-3 rounded-xl text-left">
                  <span className="text-[8px] font-black uppercase tracking-wider text-slate-400 block">
                    Catalog Price
                  </span>
                  <span className="text-sm font-black text-slate-900 block mt-1">
                    {currentCatalogPrice ? `R ${currentCatalogPrice.toFixed(2)}` : 'R 0.00'}
                  </span>
                </div>

                <div className="space-y-1.5">
                  <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wide">
                    Shelf Price (ZAR)
                  </label>
                  <input
                    type="number"
                    placeholder="e.g. 139.99"
                    value={shelfPrice}
                    onChange={e => setShelfPrice(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 rounded-xl border border-slate-200 focus:outline-none focus:border-yellow-400 text-xs font-bold text-slate-800"
                    step="0.01"
                    min="0.50"
                    max="10000"
                    required
                  />
                </div>
              </div>

              {/* Reporter Handle */}
              <div className="space-y-1.5">
                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wide">
                  4. Reporter Handle
                </label>
                <input
                  type="text"
                  placeholder="Your handle (e.g. Kabelo_Spotted)"
                  value={reporterName}
                  onChange={e => setReporterName(e.target.value)}
                  className="w-full px-3 py-2.5 bg-slate-50 rounded-xl border border-slate-200 focus:outline-none focus:border-yellow-400 text-xs font-semibold"
                />
              </div>

              {/* Shelf Photo Upload */}
              <div className="space-y-1.5">
                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wide">
                  5. Shelf Tag / Receipt Photo (Optional)
                </label>
                <div
                  id="drop-zone"
                  onDragEnter={handleDrag}
                  onDragOver={handleDrag}
                  onDragLeave={handleDrag}
                  onDrop={handleDrop}
                  className={`border-2 border-dashed rounded-xl p-4 text-center transition-all cursor-pointer relative ${
                    dragActive
                      ? 'border-[#FFE600] bg-[#FFE600]/5'
                      : 'border-slate-200 hover:border-slate-300 bg-slate-50/40'
                  }`}
                >
                  <input
                    id="receipt-file-input"
                    type="file"
                    onChange={handleFileChange}
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                    accept="image/*"
                  />

                  <div className="space-y-1">
                    <UploadCloud className="w-6 h-6 text-slate-400 mx-auto" />
                    <p className="text-[10px] text-slate-500 font-bold uppercase tracking-wider">
                      {uploadedFileName
                        ? `Selected: ${uploadedFileName}`
                        : 'Drag & drop image or click to upload proof'}
                    </p>
                    <span className="text-[8px] text-slate-400 font-medium block">
                      PNG, JPG up to 5MB supported
                    </span>
                  </div>
                </div>
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full py-3 bg-slate-900 text-white hover:bg-[#FFE600] hover:text-black transition-all rounded-xl text-xs font-black uppercase tracking-wider cursor-pointer disabled:opacity-50"
              >
                {isSubmitting ? 'Submitting Report...' : 'Submit Discrepancy Report'}
              </button>
            </form>
          </div>
        </div>

        {/* Right Column: Community Reports Feed */}
        <div className="lg:col-span-7 space-y-6">
          <div className="bg-white border border-slate-200 rounded-[28px] p-6 shadow-xs space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">
                Community Reports ({filteredReports.length})
              </span>

              {/* Filter Pills */}
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'verified', label: 'Verified' },
                    { id: 'cheaper', label: 'Cheaper In-Store' },
                    { id: 'overpriced', label: 'Price Overrun' }
                  ] as const
                ).map(tab => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveFilter(tab.id)}
                    className={`px-2.5 py-1 rounded-full text-[9px] font-black uppercase tracking-wider cursor-pointer transition-all ${
                      activeFilter === tab.id
                        ? 'bg-slate-900 text-[#FFE600]'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-4 max-h-[580px] overflow-y-auto pr-1">
              {filteredReports.map(rep => {
                const hasCatalogRef = rep.catalogPrice > 0;
                const priceDelta = rep.shelfPrice - rep.catalogPrice;
                const isUnder = hasCatalogRef && priceDelta < -0.005;
                const isOver = hasCatalogRef && priceDelta > 0.005;
                const priceDiffPercent = hasCatalogRef
                  ? (Math.abs(priceDelta) / rep.catalogPrice) * 100
                  : 0;

                return (
                  <div
                    key={rep.id}
                    className="p-4 bg-slate-50 border border-slate-200/80 rounded-2xl flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 transition-all hover:bg-slate-100/60"
                  >
                    <div className="space-y-2.5 text-left flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="bg-slate-900 text-white text-[8px] font-black uppercase tracking-wider px-2 py-0.5 rounded">
                          {rep.storeName}
                        </span>
                        <span className="bg-amber-500/10 text-amber-700 border border-amber-200/60 text-[8px] font-black uppercase px-2 py-0.5 rounded">
                          {rep.province}
                        </span>

                        {rep.status === 'verified' ? (
                          <span className="bg-emerald-500/10 text-emerald-700 border border-emerald-200/60 text-[8px] font-black uppercase px-1.5 py-0.5 rounded flex items-center gap-0.5">
                            <CheckCircle2 className="w-2.5 h-2.5" /> Verified Spot
                          </span>
                        ) : (
                          <span className="bg-yellow-500/10 text-yellow-700 border border-yellow-200/60 text-[8px] font-black uppercase px-1.5 py-0.5 rounded flex items-center gap-0.5">
                            <Clock className="w-2.5 h-2.5" /> Pending Check
                          </span>
                        )}

                        {rep.shelfPhotoUrl && /^https?:\/\//i.test(rep.shelfPhotoUrl) && (
                          <a
                            href={rep.shelfPhotoUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="bg-slate-200/70 text-slate-700 hover:text-black border border-slate-300 text-[8px] font-black uppercase px-1.5 py-0.5 rounded flex items-center gap-0.5"
                          >
                            <Camera className="w-2.5 h-2.5" /> View Proof
                          </a>
                        )}
                      </div>

                      <div className="space-y-1">
                        <span className="text-xs font-black text-slate-900 block leading-tight">
                          {rep.productName}
                        </span>
                        <span className="text-[9px] text-slate-400 font-bold block uppercase tracking-wide">
                          Reported by @{rep.reportedBy} • {timeSince(rep.date)}
                        </span>
                      </div>

                      <div className="flex items-center gap-4 pt-1 flex-wrap">
                        <div className="text-left leading-none">
                          <span className="text-[8px] text-slate-400 font-bold uppercase tracking-wider block">
                            Catalog
                          </span>
                          <span className="text-xs font-bold text-slate-500">
                            {hasCatalogRef ? `R ${rep.catalogPrice.toFixed(2)}` : 'N/A'}
                          </span>
                        </div>

                        <div className="text-left leading-none">
                          <span className="text-[8px] text-slate-400 font-bold uppercase tracking-wider block">
                            Shelf Spotted
                          </span>
                          <span className="text-xs font-black text-slate-900">
                            R {rep.shelfPrice.toFixed(2)}
                          </span>
                        </div>

                        <div
                          className={`text-left leading-none px-2 py-1 rounded-lg ${
                            isUnder
                              ? 'bg-emerald-50 text-emerald-700'
                              : isOver
                              ? 'bg-rose-50 text-rose-700'
                              : 'bg-slate-200/70 text-slate-700'
                          }`}
                        >
                          <span className="text-[8px] font-black uppercase tracking-wider block">
                            {isUnder
                              ? 'Cheaper In-Store!'
                              : isOver
                              ? 'Price Overrun'
                              : hasCatalogRef
                              ? 'Price Match'
                              : 'New Price Spot'}
                          </span>
                          <span className="text-[10px] font-black">
                            {isUnder
                              ? `-${priceDiffPercent.toFixed(1)}% saving`
                              : isOver
                              ? `+${priceDiffPercent.toFixed(1)}% mismatch`
                              : hasCatalogRef
                              ? '0.0% variance'
                              : 'No catalog ref'}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex sm:flex-col items-center sm:items-end justify-between w-full sm:w-auto border-t sm:border-t-0 border-slate-200/60 pt-3 sm:pt-0 gap-3">
                      <button
                        type="button"
                        onClick={() => handleUpvote(rep.id)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border transition-all text-[10px] font-black uppercase cursor-pointer ${
                          rep.userVoted
                            ? 'bg-[#FFE600] border-black text-black'
                            : 'bg-white border-slate-200 hover:border-slate-300 text-slate-500 hover:text-black'
                        }`}
                      >
                        <ThumbsUp className="w-3.5 h-3.5" />
                        <span>Upvote ({rep.votes})</span>
                      </button>

                      {rep.status === 'pending' && (
                        <button
                          type="button"
                          onClick={() => {
                            handleVerify(rep.id);
                            setSuccessMsg('Report marked as verified by community check!');
                            setTimeout(() => setSuccessMsg(''), 5000);
                          }}
                          className="px-2.5 py-1 text-[8px] font-black uppercase tracking-wider rounded border border-emerald-200 bg-emerald-50/60 text-emerald-700 hover:bg-emerald-600 hover:text-white hover:border-transparent transition-all cursor-pointer"
                        >
                          Verify Price Match
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}

              {filteredReports.length === 0 && (
                <div className="text-center py-16 border-2 border-dashed border-slate-100 rounded-3xl space-y-2">
                  <AlertTriangle className="w-8 h-8 text-slate-300 mx-auto" />
                  <div className="text-xs text-slate-400 font-bold uppercase tracking-wider">
                    No matching price reports found.
                  </div>
                  <p className="text-[10px] text-slate-400 max-w-xs mx-auto">
                    Switch filters or submit a shelf price discrepancy on the left!
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}