import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Building2,
  Camera,
  CheckCircle2,
  ChevronRight,
  Eye,
  EyeOff,
  HelpCircle,
  Loader2,
  MapPin,
  PackageSearch,
  ShieldCheck,
  Store,
  Truck,
  Upload,
  User,
} from 'lucide-react';
import LocationPickerMap from '../../components/Map/LocationPickerMap';
import ShopPolicyModal from './components/ShopPolicyModal';
import { useShopAuth } from '../../hooks/useShopAuth';
import { useNotification } from '../../components/Common/NotificationContext';
import { STORE_CATEGORIES, VIETNAM_LOCATIONS } from '../../data/vietnamLocations';
import {
  checkShopRegistrationAvailability,
  getShopDistributors,
  loginShopCustomer,
  registerShopCustomer,
} from '../../services/api';
import { getCloudinaryImageUrl, uploadImageToCloudinary } from '../../utils/cloudinary';
import './ShopAuth.css';

const VN_PHONE_REGEX = /^(0|\+84)(3|5|7|8|9)[0-9]{8}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const ID_CARD_REGEX = /^(\d{9}|\d{12})$/;
const TAX_CODE_REGEX = /^\d{10}(-\d{3})?$/;
const URL_REGEX = /^https?:\/\/.+/i;

function StorefrontHeroIllustration() {
  return (
    <svg
      className="auth-hero-svg"
      viewBox="0 0 460 270"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      {/* Subtle clouds */}
      <ellipse cx="76" cy="116" rx="22" ry="10" fill="#e0f2fe" />
      <ellipse cx="90" cy="112" rx="14" ry="8" fill="#e0f2fe" />
      <ellipse cx="395" cy="70" rx="20" ry="8" fill="#eff6ff" />

      {/* Ground shadow */}
      <ellipse cx="236" cy="244" rx="178" ry="12" fill="#e2e8f0" />

      {/* Delivery Truck */}
      <g>
        <rect x="74" y="144" width="84" height="58" rx="6" fill="#0ea5e9" />
        <rect x="82" y="154" width="48" height="8" rx="4" fill="#bae6fd" opacity="0.7" />
        <rect x="82" y="168" width="32" height="6" rx="3" fill="#bae6fd" opacity="0.5" />
        <path d="M158 158 H186 C192 158 197 163 199 169 L204 184 V202 H158 V158 Z" fill="#0284c7" />
        <path d="M164 164 H183 C187 164 190 167 192 171 L195 180 H164 V164 Z" fill="#e0f2fe" />
        <rect x="66" y="198" width="142" height="8" rx="4" fill="#334155" />
        <circle cx="102" cy="208" r="14" fill="#1e293b" />
        <circle cx="102" cy="208" r="6" fill="#cbd5e1" />
        <circle cx="182" cy="208" r="14" fill="#1e293b" />
        <circle cx="182" cy="208" r="6" fill="#cbd5e1" />
      </g>

      {/* Monitor / Storefront Kiosk */}
      <g>
        {/* Stand */}
        <path d="M258 214 H304 L312 238 H250 L258 214 Z" fill="#64748b" />
        <rect x="234" y="236" width="94" height="8" rx="4" fill="#334155" />

        {/* Frame */}
        <rect x="190" y="96" width="182" height="122" rx="10" fill="#1e293b" />
        <rect x="198" y="104" width="166" height="98" rx="5" fill="#ffffff" />

        {/* Storefront windows & door inside screen */}
        <rect x="206" y="118" width="44" height="74" rx="4" fill="#eff6ff" stroke="#bfdbfe" strokeWidth="1.5" />
        <rect x="312" y="118" width="44" height="74" rx="4" fill="#eff6ff" stroke="#bfdbfe" strokeWidth="1.5" />
        {/* Box icons in windows */}
        <rect x="218" y="144" width="20" height="22" rx="3" fill="#0066da" opacity="0.85" />
        <rect x="216" y="138" width="24" height="7" rx="2" fill="#38bdf8" />
        <rect x="324" y="146" width="20" height="20" rx="3" fill="#f59e0b" opacity="0.9" />
        <rect x="322" y="140" width="24" height="7" rx="2" fill="#fbbf24" />

        {/* Center Door with OPEN sign */}
        <rect x="258" y="118" width="46" height="84" rx="3" fill="#f8fafc" stroke="#cbd5e1" strokeWidth="1.5" />
        <rect x="268" y="144" width="26" height="13" rx="3" fill="#0066da" />
        <rect x="273" y="149" width="16" height="3" rx="1.5" fill="#ffffff" />
        <circle cx="297" cy="164" r="2.5" fill="#64748b" />

        {/* Striped Awning */}
        <path d="M180 96 L196 54 H366 L382 96 H180 Z" fill="#0066da" />
        <path d="M214 54 H238 L230 96 H204 L214 54 Z" fill="#38bdf8" />
        <path d="M262 54 H286 L284 96 H258 L262 54 Z" fill="#f59e0b" />
        <path d="M310 54 H334 L340 96 H314 L310 54 Z" fill="#38bdf8" />

        {/* Scalloped awning bottom */}
        <circle cx="192" cy="96" r="12" fill="#0052b3" />
        <circle cx="216" cy="96" r="12" fill="#0ea5e9" />
        <circle cx="240" cy="96" r="12" fill="#0052b3" />
        <circle cx="264" cy="96" r="12" fill="#d97706" />
        <circle cx="288" cy="96" r="12" fill="#0052b3" />
        <circle cx="312" cy="96" r="12" fill="#0ea5e9" />
        <circle cx="336" cy="96" r="12" fill="#0052b3" />
        <circle cx="360" cy="96" r="12" fill="#0ea5e9" />
      </g>

      {/* GPS Pin Badge floating top-right */}
      <g>
        <circle cx="390" cy="134" r="22" fill="#eff6ff" stroke="#93c5fd" strokeWidth="2" />
        <path
          d="M390 120 C383.5 120 378.5 125 378.5 131.5 C378.5 139.5 390 149 390 149 C390 149 401.5 139.5 401.5 131.5 C401.5 125 396.5 120 390 120 Z"
          fill="#0066da"
        />
        <circle cx="390" cy="131" r="4" fill="#ffffff" />
      </g>

      {/* Decorative Trees */}
      <g>
        <rect x="386" y="210" width="4" height="28" rx="2" fill="#64748b" />
        <ellipse cx="388" cy="198" rx="12" ry="18" fill="#10b981" />
        <rect x="408" y="218" width="4" height="20" rx="2" fill="#64748b" />
        <ellipse cx="410" cy="208" rx="9" ry="14" fill="#38bdf8" />
      </g>
    </svg>
  );
}

export default function ShopAuth() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { notify } = useNotification();
  const { setSession } = useShopAuth();

  const [tab, setTab] = useState(() =>
    searchParams.get('tab') === 'register' ? 'register' : 'login',
  );
  const [step, setStep] = useState(1);

  // Login states
  const [loginPhone, setLoginPhone] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPass, setShowLoginPass] = useState(false);
  const [loginLoading, setLoginLoading] = useState(false);

  // Register password visibility
  const [showRegPass, setShowRegPass] = useState(false);
  const [showRegConfirm, setShowRegConfirm] = useState(false);

  // Registration states (full system data)
  const [distributors, setDistributors] = useState([]);
  const [form, setForm] = useState({
    accountType: 'STORE',
    phone: '',
    email: '',
    password: '',
    confirmPassword: '',
    fullName: '',
    idCardNumber: '',
    storeName: '',
    storeCategory: 'TAP_HOA',
    taxCode: '',
    contactPhone: '',
    preferredDistributorId: '',
    registrationNotes: '',
    storePhotoUrl: '',
    province: 'TP. Hồ Chí Minh',
    district: 'Quận 1',
    ward: 'Phường Bến Nghé',
    customWard: '',
    streetAddress: '',
    latitude: '',
    longitude: '',
    acceptedPolicies: false,
  });

  const [policyModal, setPolicyModal] = useState({ open: false, tab: 'terms' });
  const openPolicyModal = (policyTab) => setPolicyModal({ open: true, tab: policyTab });

  // Per-field inline validation & server duplicate verification states
  const [fieldErrors, setFieldErrors] = useState({});
  const [verifiedFields, setVerifiedFields] = useState({});
  const [checkingField, setCheckingField] = useState('');
  const [checkingStep, setCheckingStep] = useState(false);

  const [photoUploading, setPhotoUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [helpOpen, setHelpOpen] = useState(false);

  useEffect(() => {
    let active = true;
    getShopDistributors()
      .then((res) => {
        if (active) setDistributors(res?.data || []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const switchTab = (nextTab) => {
    setTab(nextTab);
    setErrorMsg('');
    setSearchParams(nextTab === 'register' ? { tab: 'register' } : {}, { replace: true });
  };

  const selectedProvinceObj = useMemo(
    () => VIETNAM_LOCATIONS.find((p) => p.name === form.province) || VIETNAM_LOCATIONS[0],
    [form.province],
  );

  const selectedDistrictObj = useMemo(
    () =>
      selectedProvinceObj?.districts.find((d) => d.name === form.district) ||
      selectedProvinceObj?.districts[0],
    [selectedProvinceObj, form.district],
  );

  const effectiveWard = form.ward === '__OTHER__' ? form.customWard : form.ward;
  const composedAddress = useMemo(
    () =>
      [form.streetAddress.trim(), effectiveWard?.trim(), form.district, form.province]
        .filter(Boolean)
        .join(', '),
    [form.streetAddress, effectiveWard, form.district, form.province],
  );

  const updateField = (key, val) => {
    setForm((prev) => ({
      ...prev,
      [key]: val,
      ...(key === 'accountType' && val === 'CONSUMER'
        ? { storeName: '', taxCode: '', contactPhone: '' }
        : {}),
    }));
    setErrorMsg('');
    const keysToClear =
      key === 'accountType'
        ? [key, 'storeName', 'storeCategory', 'taxCode', 'contactPhone', 'idCardNumber']
        : [key];
    setFieldErrors((prev) => {
      if (!keysToClear.some((k) => prev[k])) return prev;
      const next = { ...prev };
      keysToClear.forEach((k) => delete next[k]);
      return next;
    });
    setVerifiedFields((prev) => {
      if (!keysToClear.some((k) => prev[k])) return prev;
      const next = { ...prev };
      keysToClear.forEach((k) => delete next[k]);
      return next;
    });
  };

  const handleProvinceChange = (provinceName) => {
    const pObj = VIETNAM_LOCATIONS.find((p) => p.name === provinceName);
    const firstDist = pObj?.districts?.[0];
    const firstWard = firstDist?.wards?.[0] || '';
    setForm((prev) => ({
      ...prev,
      province: provinceName,
      district: firstDist?.name || '',
      ward: firstWard,
      customWard: '',
    }));
    setFieldErrors((prev) => {
      const next = { ...prev };
      delete next.province;
      delete next.district;
      delete next.ward;
      return next;
    });
  };

  const handleDistrictChange = (districtName) => {
    const dObj = selectedProvinceObj?.districts.find((d) => d.name === districtName);
    setForm((prev) => ({
      ...prev,
      district: districtName,
      ward: dObj?.wards?.[0] || '',
      customWard: '',
    }));
    setFieldErrors((prev) => {
      const next = { ...prev };
      delete next.district;
      delete next.ward;
      return next;
    });
  };

  const getStepClientErrors = (targetStep) => {
    const errs = {};

    if (targetStep === 1) {
      const phoneClean = form.phone.trim().replace(/\s+/g, '');
      if (!phoneClean) {
        errs.phone = 'Vui lòng nhập số điện thoại đăng nhập';
      } else if (!VN_PHONE_REGEX.test(phoneClean)) {
        errs.phone = 'Số điện thoại không đúng định dạng Việt Nam (10 chữ số, đầu 03/05/07/08/09)';
      }

      const emailClean = form.email.trim();
      if (emailClean && !EMAIL_REGEX.test(emailClean)) {
        errs.email = 'Địa chỉ email không đúng định dạng (VD: cuahang@example.com)';
      }

      if (!form.password) {
        errs.password = 'Vui lòng nhập mật khẩu';
      } else if (form.password.length < 6) {
        errs.password = 'Mật khẩu phải có ít nhất 6 ký tự';
      }

      if (!form.confirmPassword) {
        errs.confirmPassword = 'Vui lòng nhập lại mật khẩu để xác nhận';
      } else if (form.password !== form.confirmPassword) {
        errs.confirmPassword = 'Mật khẩu xác nhận không khớp với mật khẩu ở trên';
      }
    }

    if (targetStep === 2) {
      if (!form.fullName.trim() || form.fullName.trim().length < 2) {
        errs.fullName = 'Vui lòng nhập đầy đủ Họ và tên (tối thiểu 2 ký tự)';
      }

      const idCard = form.idCardNumber.trim();
      if (form.accountType === 'STORE') {
        if (!form.storeName.trim() || form.storeName.trim().length < 2) {
          errs.storeName = 'Vui lòng nhập tên Cửa hàng / Bảng hiệu (tối thiểu 2 ký tự)';
        }
        if (!form.storeCategory) {
          errs.storeCategory = 'Vui lòng chọn loại hình điểm bán';
        }
        if (!idCard) {
          errs.idCardNumber = 'Cửa hàng / Điểm bán bắt buộc nhập số CCCD/CMND chủ hộ kinh doanh';
        }

        const tax = form.taxCode.trim();
        if (tax && !TAX_CODE_REGEX.test(tax)) {
          errs.taxCode = 'Mã số thuế không hợp lệ (10 chữ số hoặc 10 số-3 số, VD: 0312345678)';
        }

        const cPhone = form.contactPhone.trim().replace(/\s+/g, '');
        if (cPhone && !VN_PHONE_REGEX.test(cPhone)) {
          errs.contactPhone = 'SĐT liên hệ phụ không đúng định dạng Việt Nam (10 chữ số)';
        }
      }
      if (idCard && !ID_CARD_REGEX.test(idCard)) {
        errs.idCardNumber = 'Số CCCD/CMND phải gồm đúng 9 chữ số (CMND) hoặc 12 chữ số (CCCD)';
      }

      const photo = form.storePhotoUrl.trim();
      if (photo && !URL_REGEX.test(photo)) {
        errs.storePhotoUrl = 'Đường dẫn ảnh phải là URL hợp lệ (bắt đầu bằng https:// hoặc http://)';
      }
    }

    if (targetStep === 3) {
      if (!form.province) errs.province = 'Vui lòng chọn Tỉnh / Thành phố';
      if (!form.district) errs.district = 'Vui lòng chọn Quận / Huyện';
      if (!effectiveWard?.trim()) errs.ward = 'Vui lòng chọn hoặc nhập tên Phường / Xã';
      if (!form.streetAddress.trim() || form.streetAddress.trim().length < 3) {
        errs.streetAddress = 'Vui lòng nhập đầy đủ Số nhà, tên đường (tối thiểu 3 ký tự)';
      }
      if (form.latitude === '' || form.longitude === '') {
        errs.coordinates = 'Vui lòng ghim tọa độ GPS vị trí nhận hàng trên bản đồ';
      }
      if (!form.acceptedPolicies) {
        errs.acceptedPolicies =
          'Vui lòng đọc và tích chọn đồng ý Điều khoản dịch vụ, Chính sách bảo mật & Chính sách giao hàng trước khi hoàn tất đăng ký';
      }
    }

    return errs;
  };

  const handleFieldBlur = async (fieldName) => {
    const val = String(form[fieldName] || '').trim();
    const stepForField = ['phone', 'email', 'password', 'confirmPassword'].includes(fieldName)
      ? 1
      : ['fullName', 'idCardNumber', 'storeName', 'storeCategory', 'taxCode', 'contactPhone', 'storePhotoUrl'].includes(
            fieldName,
          )
        ? 2
        : 3;

    const clientErrs = getStepClientErrors(stepForField);
    if (clientErrs[fieldName]) {
      setFieldErrors((prev) => ({ ...prev, [fieldName]: clientErrs[fieldName] }));
      setVerifiedFields((prev) => {
        const next = { ...prev };
        delete next[fieldName];
        return next;
      });
      return;
    }

    const dbCheckFields = ['phone', 'email', 'idCardNumber', 'taxCode'];
    if (!dbCheckFields.includes(fieldName) || !val) {
      return;
    }

    setCheckingField(fieldName);
    try {
      const res = await checkShopRegistrationAvailability({
        step: stepForField,
        [fieldName]: val,
      });
      if (res?.fieldErrors?.[fieldName]) {
        setFieldErrors((prev) => ({ ...prev, [fieldName]: res.fieldErrors[fieldName] }));
        setVerifiedFields((prev) => {
          const next = { ...prev };
          delete next[fieldName];
          return next;
        });
      } else {
        setFieldErrors((prev) => {
          const next = { ...prev };
          delete next[fieldName];
          return next;
        });
        setVerifiedFields((prev) => ({ ...prev, [fieldName]: true }));
      }
    } catch {
      // Sẽ kiểm tra lại khi bấm Tiếp theo
    } finally {
      setCheckingField((curr) => (curr === fieldName ? '' : curr));
    }
  };

  const handlePhotoUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoUploading(true);
    setErrorMsg('');
    try {
      const uploaded = await uploadImageToCloudinary(file, {
        mode: 'registration',
        folder: 'registrations',
      });
      updateField('storePhotoUrl', uploaded.secureUrl || uploaded.url);
      notify.success('Đã tải ảnh lên Cloudinary thành công');
    } catch (err) {
      setFieldErrors((prev) => ({
        ...prev,
        storePhotoUrl:
          err.message ||
          'Chưa cấu hình Cloudinary hoặc tải ảnh thất bại. Bạn có thể dán URL ảnh hoặc bỏ qua.',
      }));
    } finally {
      setPhotoUploading(false);
    }
  };

  const handleLoginSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    if (!loginPhone.trim() || !loginPassword) {
      setErrorMsg('Vui lòng nhập đầy đủ số điện thoại và mật khẩu');
      return;
    }
    setLoginLoading(true);
    try {
      const res = await loginShopCustomer(loginPhone.trim(), loginPassword);
      setSession(res.token, res.customer);
      notify.success(`Xin chào ${res.customer.storeName || res.customer.fullName}!`);
      if (res.customer.approvalStatus !== 'APPROVED') {
        navigate('/shop/account');
      } else {
        navigate('/shop');
      }
    } catch (err) {
      setErrorMsg(err.message || 'Đăng nhập thất bại');
    } finally {
      setLoginLoading(false);
    }
  };

  const handleNextStep = async () => {
    setErrorMsg('');
    const clientErrs = getStepClientErrors(step);
    if (Object.keys(clientErrs).length > 0) {
      setFieldErrors((prev) => ({ ...prev, ...clientErrs }));
      setErrorMsg('Vui lòng kiểm tra lại các trường báo đỏ ở bước hiện tại trước khi tiếp tục.');
      return;
    }

    if (step === 1 || step === 2) {
      setCheckingStep(true);
      try {
        const payload =
          step === 1
            ? {
                step: 1,
                phone: form.phone.trim(),
                email: form.email.trim() || undefined,
              }
            : {
                step: 2,
                accountType: form.accountType,
                idCardNumber: form.idCardNumber.trim() || undefined,
                taxCode: form.accountType === 'STORE' ? form.taxCode.trim() || undefined : undefined,
                contactPhone:
                  form.accountType === 'STORE' ? form.contactPhone.trim() || undefined : undefined,
              };

        const res = await checkShopRegistrationAvailability(payload);
        if (!res.valid && res.fieldErrors && Object.keys(res.fieldErrors).length > 0) {
          setFieldErrors((prev) => ({ ...prev, ...res.fieldErrors }));
          setErrorMsg(
            Object.values(res.fieldErrors)[0] ||
              'Phát hiện thông tin bị trùng hoặc chưa hợp lệ. Vui lòng chỉnh sửa ô báo đỏ.',
          );
          return;
        }

        if (step === 1) {
          setVerifiedFields((prev) => ({
            ...prev,
            phone: true,
            ...(form.email.trim() ? { email: true } : {}),
          }));
        } else if (step === 2) {
          setVerifiedFields((prev) => ({
            ...prev,
            ...(form.idCardNumber.trim() ? { idCardNumber: true } : {}),
            ...(form.taxCode.trim() ? { taxCode: true } : {}),
          }));
        }
      } catch (err) {
        setErrorMsg(err.message || 'Không thể kiểm tra dữ liệu với máy chủ');
        return;
      } finally {
        setCheckingStep(false);
      }
    }

    setStep((s) => Math.min(3, s + 1));
  };

  const handleRegisterSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');

    for (const s of [1, 2, 3]) {
      const errs = getStepClientErrors(s);
      if (Object.keys(errs).length > 0) {
        setFieldErrors((prev) => ({ ...prev, ...errs }));
        setStep(s);
        setErrorMsg(`Bước ${s} còn thông tin chưa hợp lệ. Vui lòng kiểm tra các ô báo đỏ.`);
        return;
      }
    }

    setSubmitting(true);
    try {
      const res = await registerShopCustomer({
        accountType: form.accountType,
        phone: form.phone.trim(),
        email: form.email.trim() || undefined,
        password: form.password,
        fullName: form.fullName.trim(),
        idCardNumber: form.idCardNumber.trim() || undefined,
        storeName: form.accountType === 'STORE' ? form.storeName.trim() : undefined,
        storeCategory: form.accountType === 'STORE' ? form.storeCategory : undefined,
        taxCode: form.accountType === 'STORE' ? form.taxCode.trim() || undefined : undefined,
        contactPhone: form.accountType === 'STORE' ? form.contactPhone.trim() || undefined : undefined,
        preferredDistributorId: form.preferredDistributorId || undefined,
        registrationNotes: form.registrationNotes.trim() || undefined,
        storePhotoUrl: form.storePhotoUrl.trim() || undefined,
        province: form.province,
        district: form.district,
        ward: effectiveWard.trim(),
        streetAddress: form.streetAddress.trim(),
        latitude: Number(form.latitude),
        longitude: Number(form.longitude),
        acceptedPolicies: Boolean(form.acceptedPolicies),
      });

      setSession(res.token, res.customer);
      notify.success('Đã gửi hồ sơ đăng ký! Admin sẽ sớm kiểm duyệt thông tin, địa chỉ và tọa độ GPS.');
      navigate('/shop/account');
    } catch (err) {
      if (err.fieldErrors && Object.keys(err.fieldErrors).length > 0) {
        setFieldErrors((prev) => ({ ...prev, ...err.fieldErrors }));
      }
      if (err.errorStep) {
        setStep(err.errorStep);
      }
      setErrorMsg(err.message || 'Đăng ký hồ sơ thất bại');
    } finally {
      setSubmitting(false);
    }
  };

  const renderFieldFeedback = (key, okText = 'Hợp lệ & có thể sử dụng') => {
    if (checkingField === key) {
      return (
        <span className="sp-hint checking">
          <Loader2 size={12} className="loc-spin" /> Đang kiểm tra trùng lặp...
        </span>
      );
    }
    if (fieldErrors[key]) {
      return (
        <span className="sp-hint error">
          <AlertCircle size={12} /> {fieldErrors[key]}
        </span>
      );
    }
    if (verifiedFields[key]) {
      return (
        <span className="sp-hint ok">
          <CheckCircle2 size={12} /> {okText}
        </span>
      );
    }
    return null;
  };

  const stepHasError = (targetStep) => {
    const map = {
      1: ['phone', 'email', 'password', 'confirmPassword'],
      2: ['fullName', 'idCardNumber', 'storeName', 'storeCategory', 'taxCode', 'contactPhone', 'storePhotoUrl'],
      3: ['province', 'district', 'ward', 'streetAddress', 'coordinates', 'acceptedPolicies'],
    };
    return (map[targetStep] || []).some((k) => Boolean(fieldErrors[k]));
  };

  return (
    <div className="sp-auth-page">
      {/* Shopee-style Clean White Header */}
      <header className="sp-auth-header">
        <div className="sp-auth-container sp-header-inner">
          <div className="sp-header-left">
            <Link to="/shop" className="sp-brand-link">
              <img src="/logo.png" alt="Logo DMS-NPP TradeLedger" className="sp-brand-logo-img" />
              <span className="sp-brand-word">TradeLedger</span>
            </Link>
            <span className="sp-header-divider" />
            <h1 className="sp-header-page-title">
              {tab === 'login' ? 'Kênh Đặt Hàng' : 'Đăng ký tài khoản'}
            </h1>
          </div>

          <div className="sp-header-right">
            <Link to="/shop" className="sp-header-ghost-link">
              Quay lại Cửa hàng
            </Link>
            <button
              type="button"
              className="sp-help-link"
              onClick={() => setHelpOpen((prev) => !prev)}
            >
              <HelpCircle size={15} />
              <span>Bạn cần giúp đỡ?</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Split Stage */}
      <main className="sp-auth-stage">
        <div
          className={`sp-auth-container sp-split-grid ${
            tab === 'register' ? 'is-register-mode' : ''
          }`}
        >
          {/* Left Hero Column (Shopee Seller Center style) */}
          <section className="sp-hero-col">
            <div className="sp-hero-copy">
              <h2 className="sp-hero-title">
                {tab === 'login' ? 'Đặt hàng chuyên nghiệp' : 'Mở tài khoản nhanh chóng'}
              </h2>
              <p className="sp-hero-subtitle">
                {tab === 'login'
                  ? 'Kết nối trực tiếp kho Nhà Phân Phối TradeLedger — đặt hàng B2B giá sỉ & B2C chuẩn tồn FEFO, thanh toán VietQR tự động.'
                  : 'Đăng ký hồ sơ đầy đủ kèm ghim tọa độ GPS. Admin xác minh thông tin, địa chỉ & phân bổ NPP gần bạn nhất.'}
              </p>
            </div>

            <StorefrontHeroIllustration />

            <div className="sp-hero-highlights">
              <div className="sp-highlight-item">
                <ShieldCheck size={16} />
                <span>Admin xác minh thông tin &amp; tọa độ GPS chuẩn xác</span>
              </div>
              <div className="sp-highlight-item">
                <Truck size={16} />
                <span>Giao hàng tối ưu tuyến OSRM từ kho NPP gần nhất</span>
              </div>
              <div className="sp-highlight-item">
                <Store size={16} />
                <span>Tài khoản Điểm bán (B2B) hưởng chiết khấu sỉ 12%</span>
              </div>
            </div>
          </section>

          {/* Right Floating Auth Card Column */}
          <section className="sp-card-col">
            <div className={`sp-auth-card ${tab === 'register' ? 'wide' : ''}`}>
              {tab === 'login' ? (
                <>
                  <div className="sp-card-top">
                    <h3>Đăng nhập</h3>
                    <div className="sp-callout-pill">
                      <span>B2B &amp; B2C Portal</span>
                    </div>
                  </div>

                  {errorMsg && (
                    <div className="sp-error-banner">
                      <AlertCircle size={15} />
                      <span>{errorMsg}</span>
                    </div>
                  )}

                  <form className="sp-login-form" onSubmit={handleLoginSubmit} noValidate>
                    <div className="sp-field">
                      <input
                        type="tel"
                        placeholder="Số điện thoại đăng nhập (VD: 0912345678)"
                        value={loginPhone}
                        onChange={(e) => {
                          setLoginPhone(e.target.value);
                          setErrorMsg('');
                        }}
                        autoComplete="tel"
                      />
                    </div>

                    <div className="sp-field">
                      <div className="sp-password-wrap">
                        <input
                          type={showLoginPass ? 'text' : 'password'}
                          placeholder="Mật khẩu"
                          value={loginPassword}
                          onChange={(e) => {
                            setLoginPassword(e.target.value);
                            setErrorMsg('');
                          }}
                          autoComplete="current-password"
                        />
                        <button
                          type="button"
                          className="sp-eye-btn"
                          onClick={() => setShowLoginPass((v) => !v)}
                          aria-label={showLoginPass ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                        >
                          {showLoginPass ? <EyeOff size={17} /> : <Eye size={17} />}
                        </button>
                      </div>
                    </div>

                    <button
                      type="submit"
                      className="sp-primary-submit"
                      disabled={loginLoading || !loginPhone.trim() || !loginPassword}
                    >
                      {loginLoading ? 'ĐANG XÁC THỰC...' : 'ĐĂNG NHẬP'}
                    </button>

                    <div className="sp-login-sublinks">
                      <button
                        type="button"
                        className="sp-text-link"
                        onClick={() =>
                          notify.info(
                            'Vui lòng liên hệ Quản trị viên NPP qua tổng đài 1900-8888 để cấp lại mật khẩu.',
                          )
                        }
                      >
                        Quên mật khẩu
                      </button>
                      <Link to="/shop" className="sp-text-link">
                        Xem sản phẩm trước
                      </Link>
                    </div>
                  </form>

                  <div className="sp-divider">
                    <span>HOẶC</span>
                  </div>

                  <div className="sp-alt-buttons">
                    <button
                      type="button"
                      className="sp-alt-btn"
                      onClick={() => {
                        updateField('accountType', 'STORE');
                        switchTab('register');
                      }}
                    >
                      <Store size={16} color="#0066da" />
                      <span>Mở điểm bán B2B</span>
                    </button>
                    <button
                      type="button"
                      className="sp-alt-btn"
                      onClick={() => {
                        updateField('accountType', 'CONSUMER');
                        switchTab('register');
                      }}
                    >
                      <User size={16} color="#0284c7" />
                      <span>Đăng ký cá nhân</span>
                    </button>
                  </div>

                  <p className="sp-terms-note">
                    Bằng việc đăng nhập, bạn đồng ý với{' '}
                    <button
                      type="button"
                      className="sp-policy-inline-link"
                      onClick={() => openPolicyModal('terms')}
                    >
                      Điều khoản dịch vụ
                    </button>{' '}
                    &amp;{' '}
                    <button
                      type="button"
                      className="sp-policy-inline-link"
                      onClick={() => openPolicyModal('privacy')}
                    >
                      Chính sách bảo mật
                    </button>{' '}
                    của DMS-NPP TradeLedger.
                  </p>

                  <div className="sp-card-bottom-switch">
                    <span>Bạn mới biết đến TradeLedger Shop?</span>
                    <button type="button" onClick={() => switchTab('register')}>
                      Đăng ký
                    </button>
                  </div>
                </>
              ) : (
                /* REGISTER 3-STEP WIZARD */
                <form className="sp-register-form" onSubmit={handleRegisterSubmit} noValidate>
                  <div className="sp-card-top">
                    <div>
                      <h3>Đăng ký tài khoản</h3>
                      <p className="sp-reg-sub">
                        Kiểm tra lỗi &amp; trùng lặp trực tiếp ở từng bước trước khi gửi Admin duyệt.
                      </p>
                    </div>
                  </div>

                  {/* Compact Stepper */}
                  <div className="sp-stepper">
                    {[
                      { num: 1, label: 'Tài khoản' },
                      { num: 2, label: 'Định danh' },
                      { num: 3, label: 'Địa chỉ & GPS' },
                    ].map((s) => {
                      const hasErr = stepHasError(s.num);
                      return (
                        <button
                          key={s.num}
                          type="button"
                          className={`sp-step-pill ${
                            hasErr
                              ? 'has-err'
                              : step === s.num
                                ? 'active'
                                : step > s.num
                                  ? 'done'
                                  : ''
                          }`}
                          onClick={() => {
                            if (s.num < step) setStep(s.num);
                          }}
                        >
                          <span className="sp-step-dot">
                            {hasErr ? (
                              <AlertCircle size={12} />
                            ) : step > s.num ? (
                              <CheckCircle2 size={12} />
                            ) : (
                              s.num
                            )}
                          </span>
                          <span>{s.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  {errorMsg && (
                    <div className="sp-error-banner">
                      <AlertCircle size={15} />
                      <span>{errorMsg}</span>
                    </div>
                  )}

                  {/* STEP 1 */}
                  {step === 1 && (
                    <div className="sp-step-body">
                      <div className="sp-field">
                        <label>
                          Loại tài khoản <span className="req">*</span>
                        </label>
                        <div className="sp-type-grid">
                          <button
                            type="button"
                            className={`sp-type-card ${form.accountType === 'STORE' ? 'selected' : ''}`}
                            onClick={() => updateField('accountType', 'STORE')}
                          >
                            <Store size={18} />
                            <div>
                              <strong>Cửa hàng / Đại lý (B2B)</strong>
                              <small>Giá sỉ -12% &amp; khuyến mãi NPP</small>
                            </div>
                          </button>
                          <button
                            type="button"
                            className={`sp-type-card ${form.accountType === 'CONSUMER' ? 'selected' : ''}`}
                            onClick={() => updateField('accountType', 'CONSUMER')}
                          >
                            <User size={18} />
                            <div>
                              <strong>Khách cá nhân (B2C)</strong>
                              <small>Mua lẻ giao tận nơi theo GPS</small>
                            </div>
                          </button>
                        </div>
                      </div>

                      <div className="sp-grid-2">
                        <div className={`sp-field ${fieldErrors.phone ? 'has-error' : ''}`}>
                          <label>
                            Số điện thoại <span className="req">*</span>
                          </label>
                          <input
                            type="tel"
                            placeholder="VD: 0912345678"
                            value={form.phone}
                            onChange={(e) => updateField('phone', e.target.value)}
                            onBlur={() => handleFieldBlur('phone')}
                          />
                          {renderFieldFeedback('phone', 'SĐT hợp lệ & chưa đăng ký')}
                        </div>

                        <div className={`sp-field ${fieldErrors.email ? 'has-error' : ''}`}>
                          <label>Email liên hệ</label>
                          <input
                            type="email"
                            placeholder="VD: cuahang@example.com"
                            value={form.email}
                            onChange={(e) => updateField('email', e.target.value)}
                            onBlur={() => handleFieldBlur('email')}
                          />
                          {renderFieldFeedback('email', 'Email hợp lệ & chưa sử dụng')}
                        </div>
                      </div>

                      <div className="sp-grid-2">
                        <div className={`sp-field ${fieldErrors.password ? 'has-error' : ''}`}>
                          <label>
                            Mật khẩu (tối thiểu 6 ký tự) <span className="req">*</span>
                          </label>
                          <div className="sp-password-wrap">
                            <input
                              type={showRegPass ? 'text' : 'password'}
                              placeholder="Nhập mật khẩu"
                              value={form.password}
                              onChange={(e) => updateField('password', e.target.value)}
                              onBlur={() => handleFieldBlur('password')}
                            />
                            <button
                              type="button"
                              className="sp-eye-btn"
                              onClick={() => setShowRegPass((v) => !v)}
                            >
                              {showRegPass ? <EyeOff size={16} /> : <Eye size={16} />}
                            </button>
                          </div>
                          {renderFieldFeedback('password')}
                        </div>

                        <div className={`sp-field ${fieldErrors.confirmPassword ? 'has-error' : ''}`}>
                          <label>
                            Xác nhận mật khẩu <span className="req">*</span>
                          </label>
                          <div className="sp-password-wrap">
                            <input
                              type={showRegConfirm ? 'text' : 'password'}
                              placeholder="Nhập lại mật khẩu"
                              value={form.confirmPassword}
                              onChange={(e) => updateField('confirmPassword', e.target.value)}
                              onBlur={() => handleFieldBlur('confirmPassword')}
                            />
                            <button
                              type="button"
                              className="sp-eye-btn"
                              onClick={() => setShowRegConfirm((v) => !v)}
                            >
                              {showRegConfirm ? <EyeOff size={16} /> : <Eye size={16} />}
                            </button>
                          </div>
                          {renderFieldFeedback('confirmPassword')}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* STEP 2 */}
                  {step === 2 && (
                    <div className="sp-step-body">
                      <div className="sp-grid-2">
                        <div className={`sp-field ${fieldErrors.fullName ? 'has-error' : ''}`}>
                          <label>
                            Họ và tên {form.accountType === 'STORE' ? 'chủ tiệm' : ''}{' '}
                            <span className="req">*</span>
                          </label>
                          <input
                            type="text"
                            placeholder="VD: Nguyễn Văn An"
                            value={form.fullName}
                            onChange={(e) => updateField('fullName', e.target.value)}
                            onBlur={() => handleFieldBlur('fullName')}
                          />
                          {renderFieldFeedback('fullName')}
                        </div>

                        <div className={`sp-field ${fieldErrors.idCardNumber ? 'has-error' : ''}`}>
                          <label>
                            Số CCCD / CMND {form.accountType === 'STORE' && <span className="req">*</span>}
                          </label>
                          <input
                            type="text"
                            placeholder="9 hoặc 12 chữ số"
                            value={form.idCardNumber}
                            onChange={(e) => updateField('idCardNumber', e.target.value)}
                            onBlur={() => handleFieldBlur('idCardNumber')}
                          />
                          {renderFieldFeedback('idCardNumber', 'CCCD hợp lệ & chưa trùng')}
                        </div>
                      </div>

                      {form.accountType === 'STORE' && (
                        <>
                          <div className="sp-grid-2">
                            <div className={`sp-field ${fieldErrors.storeName ? 'has-error' : ''}`}>
                              <label>
                                Tên Cửa hàng / Bảng hiệu <span className="req">*</span>
                              </label>
                              <input
                                type="text"
                                placeholder="VD: Tạp hóa Minh Tâm"
                                value={form.storeName}
                                onChange={(e) => updateField('storeName', e.target.value)}
                                onBlur={() => handleFieldBlur('storeName')}
                              />
                              {renderFieldFeedback('storeName')}
                            </div>

                            <div className={`sp-field ${fieldErrors.storeCategory ? 'has-error' : ''}`}>
                              <label>
                                Loại hình điểm bán <span className="req">*</span>
                              </label>
                              <select
                                value={form.storeCategory}
                                onChange={(e) => updateField('storeCategory', e.target.value)}
                              >
                                {STORE_CATEGORIES.map((c) => (
                                  <option key={c.value} value={c.value}>
                                    {c.label}
                                  </option>
                                ))}
                              </select>
                              {renderFieldFeedback('storeCategory')}
                            </div>
                          </div>

                          <div className="sp-grid-2">
                            <div className={`sp-field ${fieldErrors.taxCode ? 'has-error' : ''}`}>
                              <label>Mã số thuế / GPKD (tùy chọn)</label>
                              <input
                                type="text"
                                placeholder="VD: 0312345678"
                                value={form.taxCode}
                                onChange={(e) => updateField('taxCode', e.target.value)}
                                onBlur={() => handleFieldBlur('taxCode')}
                              />
                              {renderFieldFeedback('taxCode', 'MST hợp lệ & chưa trùng')}
                            </div>

                            <div className={`sp-field ${fieldErrors.contactPhone ? 'has-error' : ''}`}>
                              <label>SĐT nhận hàng phụ</label>
                              <input
                                type="tel"
                                placeholder="VD: 0909888777"
                                value={form.contactPhone}
                                onChange={(e) => updateField('contactPhone', e.target.value)}
                                onBlur={() => handleFieldBlur('contactPhone')}
                              />
                              {renderFieldFeedback('contactPhone')}
                            </div>
                          </div>
                        </>
                      )}

                      <div className="sp-grid-2">
                        <div className="sp-field">
                          <label>
                            <Building2 size={13} /> NPP mong muốn phụ trách
                          </label>
                          <select
                            value={form.preferredDistributorId}
                            onChange={(e) => updateField('preferredDistributorId', e.target.value)}
                          >
                            <option value="">-- Admin tự chọn NPP gần nhất --</option>
                            {distributors.map((d) => (
                              <option key={d.id} value={d.id}>
                                {d.code} — {d.name}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="sp-field">
                          <label>Ghi chú khung giờ giao hàng</label>
                          <input
                            type="text"
                            placeholder="VD: Nhận hàng 8h–17h..."
                            value={form.registrationNotes}
                            onChange={(e) => updateField('registrationNotes', e.target.value)}
                          />
                        </div>
                      </div>

                      <div className={`sp-field ${fieldErrors.storePhotoUrl ? 'has-error' : ''}`}>
                        <label>
                          <Camera size={13} /> Ảnh mặt tiền cửa hàng (Cloudinary — tùy chọn)
                        </label>
                        <div className="sp-upload-row">
                          <label className="sp-upload-btn">
                            {photoUploading ? (
                              <Loader2 size={14} className="loc-spin" />
                            ) : (
                              <Upload size={14} />
                            )}
                            <span>{photoUploading ? 'Đang tải...' : 'Tải ảnh'}</span>
                            <input
                              type="file"
                              accept="image/jpeg,image/png,image/webp"
                              onChange={handlePhotoUpload}
                              disabled={photoUploading}
                              hidden
                            />
                          </label>
                          <input
                            type="url"
                            placeholder="Hoặc dán URL ảnh Cloudinary..."
                            value={form.storePhotoUrl}
                            onChange={(e) => updateField('storePhotoUrl', e.target.value)}
                            onBlur={() => handleFieldBlur('storePhotoUrl')}
                          />
                        </div>
                        {renderFieldFeedback('storePhotoUrl')}
                        {form.storePhotoUrl && !fieldErrors.storePhotoUrl && (
                          <div className="sp-photo-preview">
                            <img
                              src={getCloudinaryImageUrl(form.storePhotoUrl, {
                                width: 420,
                                height: 180,
                                crop: 'fill',
                              })}
                              alt="Ảnh cửa hàng"
                            />
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* STEP 3 */}
                  {step === 3 && (
                    <div className="sp-step-body">
                      <div className="sp-grid-3">
                        <div className={`sp-field ${fieldErrors.province ? 'has-error' : ''}`}>
                          <label>
                            Tỉnh / Thành <span className="req">*</span>
                          </label>
                          <select
                            value={form.province}
                            onChange={(e) => handleProvinceChange(e.target.value)}
                          >
                            {VIETNAM_LOCATIONS.map((p) => (
                              <option key={p.name} value={p.name}>
                                {p.name}
                              </option>
                            ))}
                          </select>
                          {renderFieldFeedback('province')}
                        </div>

                        <div className={`sp-field ${fieldErrors.district ? 'has-error' : ''}`}>
                          <label>
                            Quận / Huyện <span className="req">*</span>
                          </label>
                          <select
                            value={form.district}
                            onChange={(e) => handleDistrictChange(e.target.value)}
                          >
                            {(selectedProvinceObj?.districts || []).map((d) => (
                              <option key={d.name} value={d.name}>
                                {d.name}
                              </option>
                            ))}
                          </select>
                          {renderFieldFeedback('district')}
                        </div>

                        <div className={`sp-field ${fieldErrors.ward ? 'has-error' : ''}`}>
                          <label>
                            Phường / Xã <span className="req">*</span>
                          </label>
                          <select
                            value={form.ward}
                            onChange={(e) => updateField('ward', e.target.value)}
                          >
                            {(selectedDistrictObj?.wards || []).map((w) => (
                              <option key={w} value={w}>
                                {w}
                              </option>
                            ))}
                            <option value="__OTHER__">Khác (tự nhập)...</option>
                          </select>
                          {form.ward !== '__OTHER__' && renderFieldFeedback('ward')}
                        </div>
                      </div>

                      {form.ward === '__OTHER__' && (
                        <div className={`sp-field ${fieldErrors.ward ? 'has-error' : ''}`}>
                          <label>
                            Nhập tên Phường / Xã <span className="req">*</span>
                          </label>
                          <input
                            type="text"
                            placeholder="VD: Phường Tân Định"
                            value={form.customWard}
                            onChange={(e) => {
                              updateField('customWard', e.target.value);
                              setFieldErrors((prev) => {
                                const next = { ...prev };
                                delete next.ward;
                                return next;
                              });
                            }}
                          />
                          {renderFieldFeedback('ward')}
                        </div>
                      )}

                      <div className={`sp-field ${fieldErrors.streetAddress ? 'has-error' : ''}`}>
                        <label>
                          Số nhà, tên đường <span className="req">*</span>
                        </label>
                        <input
                          type="text"
                          placeholder="VD: 125 Đường Lê Lợi"
                          value={form.streetAddress}
                          onChange={(e) => updateField('streetAddress', e.target.value)}
                          onBlur={() => handleFieldBlur('streetAddress')}
                        />
                        {renderFieldFeedback('streetAddress')}
                      </div>

                      <div className={`sp-field ${fieldErrors.coordinates ? 'has-error' : ''}`}>
                        <label>
                          <MapPin size={13} /> Ghim tọa độ GPS nhận hàng <span className="req">*</span>
                        </label>
                        <LocationPickerMap
                          latitude={form.latitude}
                          longitude={form.longitude}
                          searchQuery={composedAddress}
                          defaultCenter={selectedDistrictObj?.center || selectedProvinceObj?.center}
                          height="240px"
                          onChange={({ latitude, longitude }) => {
                            setForm((prev) => ({
                              ...prev,
                              latitude: String(latitude),
                              longitude: String(longitude),
                            }));
                            setFieldErrors((prev) => {
                              const next = { ...prev };
                              delete next.coordinates;
                              return next;
                            });
                          }}
                        />
                        {renderFieldFeedback('coordinates')}
                      </div>

                      <div
                        className={`sp-policy-consent-box ${fieldErrors.acceptedPolicies ? 'has-error' : ''}`}
                      >
                        <label className="sp-policy-checkbox-label">
                          <input
                            type="checkbox"
                            checked={form.acceptedPolicies}
                            onChange={(e) => updateField('acceptedPolicies', e.target.checked)}
                          />
                          <span>
                            Tôi đã đọc và đồng ý với{' '}
                            <button
                              type="button"
                              className="sp-policy-inline-link"
                              onClick={() => openPolicyModal('terms')}
                            >
                              Điều khoản dịch vụ
                            </button>
                            ,{' '}
                            <button
                              type="button"
                              className="sp-policy-inline-link"
                              onClick={() => openPolicyModal('privacy')}
                            >
                              Chính sách bảo mật &amp; xử lý dữ liệu cá nhân (NĐ 13/2023/NĐ-CP)
                            </button>{' '}
                            và{' '}
                            <button
                              type="button"
                              className="sp-policy-inline-link"
                              onClick={() => openPolicyModal('shipping')}
                            >
                              Chính sách giao hàng &amp; đổi trả
                            </button>
                            . <span className="req">*</span>
                          </span>
                        </label>
                        <p className="sp-policy-data-note">
                          Thông tin SĐT, CCCD/CMND, địa chỉ và tọa độ GPS chỉ được sử dụng để xác
                          minh hồ sơ đại lý, phân bổ NPP và tối ưu lộ trình giao nhận.
                        </p>
                        {renderFieldFeedback('acceptedPolicies')}
                      </div>
                    </div>
                  )}

                  <div className="sp-wizard-actions">
                    {step > 1 ? (
                      <button
                        type="button"
                        className="sp-btn-back"
                        onClick={() => {
                          setErrorMsg('');
                          setStep((s) => s - 1);
                        }}
                      >
                        <ArrowLeft size={15} />
                        <span>Quay lại</span>
                      </button>
                    ) : (
                      <div />
                    )}

                    {step < 3 ? (
                      <button
                        type="button"
                        className="sp-primary-submit inline"
                        onClick={handleNextStep}
                        disabled={checkingStep}
                      >
                        {checkingStep ? (
                          <>
                            <Loader2 size={15} className="loc-spin" />
                            <span>Đang kiểm tra...</span>
                          </>
                        ) : (
                          <>
                            <span>TIẾP THEO</span>
                            <ArrowRight size={15} />
                          </>
                        )}
                      </button>
                    ) : (
                      <button
                        type="submit"
                        className="sp-primary-submit inline"
                        disabled={submitting}
                      >
                        {submitting ? 'ĐANG GỬI HỒ SƠ...' : 'HOÀN TẤT ĐĂNG KÝ'}
                      </button>
                    )}
                  </div>

                  <div className="sp-card-bottom-switch">
                    <span>Bạn đã có tài khoản?</span>
                    <button type="button" onClick={() => switchTab('login')}>
                      Đăng nhập
                    </button>
                  </div>
                </form>
              )}
            </div>

            {/* Bottom Floating Secondary Card (like Shopee's "Đăng nhập với tài khoản Chính/ Phụ >") */}
            <Link to="/login" className="sp-sub-card-link">
              <span>Đăng nhập Hệ thống Quản trị ERP (Admin / Kế toán / Kho)</span>
              <ChevronRight size={16} />
            </Link>
          </section>
        </div>
      </main>

      {/* Help Popover */}
      {helpOpen && (
        <div className="sp-help-backdrop" onClick={() => setHelpOpen(false)}>
          <div className="sp-help-dialog" onClick={(e) => e.stopPropagation()}>
            <h4>Trung tâm Hỗ trợ TradeLedger Shop</h4>
            <ul>
              <li>
                <PackageSearch size={15} /> Mọi tài khoản mới (Cửa hàng &amp; Khách lẻ) sẽ được Admin
                kiểm duyệt thông tin, địa chỉ và tọa độ GPS trong thời gian sớm nhất.
              </li>
              <li>
                <MapPin size={15} /> Hãy ghim đúng vị trí cửa hàng trên bản đồ để xe tải NPP giao
                hàng nhanh và chính xác.
              </li>
              <li>
                <ShieldCheck size={15} /> Tổng đài hỗ trợ đăng ký: <strong>1900-8888</strong> (8h00 –
                17h30).
              </li>
            </ul>
            <button
              type="button"
              className="sp-primary-submit"
              onClick={() => setHelpOpen(false)}
            >
              ĐÃ HIỂU
            </button>
          </div>
        </div>
      )}

      {/* Policy Viewer Modal */}
      <ShopPolicyModal
        isOpen={policyModal.open}
        initialTab={policyModal.tab}
        showAcceptAction={tab === 'register'}
        onClose={() => setPolicyModal((prev) => ({ ...prev, open: false }))}
        onAccept={() => {
          updateField('acceptedPolicies', true);
          setPolicyModal((prev) => ({ ...prev, open: false }));
        }}
      />

      {/* Minimal Clean Footer */}
      <footer className="sp-auth-footer">
        <div className="sp-auth-container sp-footer-inner">
          <span>© {new Date().getFullYear()} DMS-NPP TradeLedger. Tất cả các quyền được bảo lưu.</span>
          <div className="sp-footer-links">
            <button
              type="button"
              className="sp-footer-link-btn"
              onClick={() => openPolicyModal('terms')}
            >
              Điều khoản
            </button>
            <button
              type="button"
              className="sp-footer-link-btn"
              onClick={() => openPolicyModal('privacy')}
            >
              Bảo mật
            </button>
            <button
              type="button"
              className="sp-footer-link-btn"
              onClick={() => openPolicyModal('shipping')}
            >
              Giao hàng &amp; Đổi trả
            </button>
            <Link to="/shop">Cổng Đặt Hàng</Link>
            <Link to="/login">ERP Nội bộ</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
