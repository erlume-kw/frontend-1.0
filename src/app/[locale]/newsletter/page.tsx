'use client';

// Standalone newsletter / "stay in the loop" page — a shareable link (bio,
// campaigns, feature highlights) that does the SAME OTP-verified subscribe as
// the popup and footer (requestEmailOtp → VerifyEmailModal → subscribeNewsletter),
// so every signup is a real, verified subscriber. Copy lives in messages/*.json
// under "NewsletterPage"; form labels reuse the shared "Footer" keys.

import React, { useState } from 'react';
import { useTranslations } from 'next-intl';
import SiteHeader from '@/components/layout/SiteHeader';
import PageLayout from '@/components/layout/PageLayout';
import SideMenu from '@/components/layout/SideMenu';
import MaxWidthContainer from '@/components/layout/MaxWidthContainer';
import ErrorModal from '@/components/ErrorModal';
import VerifyEmailModal from '@/components/VerifyEmailModal';
import { requestEmailOtp, subscribeNewsletter } from '@/services/api';
import { useIsDesktop } from '@/lib/useIsDesktop';

const isValidEmail = (val: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val.trim());

export default function NewsletterPage() {
  const isDesktop = useIsDesktop();
  const t = useTranslations('NewsletterPage');
  const tf = useTranslations('Footer');

  const [menuOpen, setMenuOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [emailError, setEmailError] = useState('');
  const [errorOpen, setErrorOpen] = useState(false);
  const [success, setSuccess] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [otpModalVisible, setOtpModalVisible] = useState(false);

  const highlights = t.raw('highlights') as { title: string; body: string }[];

  const showError = (message: string) => {
    setEmailError(message);
    setErrorOpen(true);
  };

  const completeSubscribe = async () => {
    setOtpModalVisible(false);
    try {
      await subscribeNewsletter(email);
      setSuccess(true);
      setEmail('');
    } catch (error: any) {
      showError(error?.message || tf('genericError'));
    } finally {
      setVerifying(false);
    }
  };

  const handleSubscribe = async () => {
    if (!isValidEmail(email)) {
      showError(tf('invalidEmail'));
      return;
    }
    setVerifying(true);
    setEmailError('');
    try {
      // Emails that verified once (any flow) skip the OTP entirely.
      const { alreadyVerified } = await requestEmailOtp(email.trim());
      if (alreadyVerified) {
        await completeSubscribe();
        return;
      }
      setOtpModalVisible(true);
    } catch (error: any) {
      showError(error?.message || tf('genericError'));
      setVerifying(false);
    }
  };

  return (
    <PageLayout
      menu={<SideMenu visible={menuOpen} onClose={() => setMenuOpen(false)} />}
      header={<SiteHeader onMenuPress={() => setMenuOpen(true)} />}
    >
      <MaxWidthContainer>
        {/* Hero */}
        <div className={`flex flex-col gap-3 pb-6 pt-10 ${isDesktop ? 'px-16' : 'px-4'}`}>
          <h1 className={`font-clash font-medium uppercase leading-[1.2] tracking-[1px] text-primary ${isDesktop ? 'text-[56px]' : 'text-[34px]'}`}>
            {t('title')}
          </h1>
          <span className={`font-dm leading-6 text-muted ${isDesktop ? 'text-[16px]' : 'text-[15px]'}`}>
            {t('subtitle')}
          </span>
        </div>

        {/* Signup */}
        <div className={`${isDesktop ? 'px-16' : 'px-4'}`}>
          <div className="w-full max-w-[480px]">
            {success ? (
              <span className="font-dm font-medium text-[16px] text-secondary">{tf('subscribed')}</span>
            ) : (
              <div className="flex flex-col gap-3">
                <input
                  className={`h-[52px] w-full border border-border px-4 font-dm text-[15px] text-black outline-none placeholder:text-muted ${emailError ? 'border-error' : ''}`}
                  placeholder={tf('emailPlaceholder')}
                  value={email}
                  onChange={e => {
                    setEmail(e.target.value);
                    if (emailError) setEmailError('');
                  }}
                  type="email"
                  autoCapitalize="none"
                />
                <button
                  className={`flex h-[52px] items-center justify-center bg-secondary ${verifying ? 'opacity-60' : ''}`}
                  onClick={handleSubscribe}
                  disabled={verifying}
                >
                  <span className="font-clash font-medium text-[14px] uppercase tracking-[1.2px] text-white">
                    {verifying ? tf('verifying') : tf('subscribe')}
                  </span>
                </button>
                <span className="font-dm text-[12px] text-muted">{t('note')}</span>
              </div>
            )}
          </div>
        </div>

        {/* Feature highlights */}
        <div className={`flex flex-col gap-5 pb-12 pt-12 ${isDesktop ? 'px-16' : 'px-4'}`}>
          <span className="font-clash font-medium text-[13px] uppercase tracking-[1.5px] text-muted">
            {t('highlightsTitle')}
          </span>
          <div className={`grid gap-6 ${isDesktop ? 'grid-cols-2' : 'grid-cols-1'}`}>
            {highlights.map((h, i) => (
              <div key={i} className="flex flex-col gap-2 border-t border-border pt-4">
                <span className="font-clash font-medium text-[18px] leading-[1.3] text-primary">{h.title}</span>
                <span className="font-dm text-[14px] leading-6 text-muted">{h.body}</span>
              </div>
            ))}
          </div>
        </div>
      </MaxWidthContainer>

      <ErrorModal
        visible={errorOpen && !!emailError}
        title={tf('newsletterModalTitle')}
        message={emailError}
        onClose={() => setErrorOpen(false)}
      />
      <VerifyEmailModal
        visible={otpModalVisible}
        email={email.trim()}
        onClose={() => {
          setOtpModalVisible(false);
          setVerifying(false);
        }}
        onVerified={completeSubscribe}
      />
    </PageLayout>
  );
}
