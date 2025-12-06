import { useState, useEffect, useCallback } from 'react';
import { Toaster, toast } from 'sonner';
import { AuthSection } from '@/components/AuthSection';
import { PaymentForm } from '@/components/PaymentForm';
import { PaymentsList } from '@/components/PaymentsList';
import { MortgageInfo } from '@/components/MortgageInfo';
import { MortgageSelector } from '@/components/MortgageSelector';
import { MortgageForm } from '@/components/MortgageForm';
import { BonificationForm } from '@/components/BonificationForm';
import { AmortizationSchedule } from '@/components/AmortizationSchedule';
import { EarlyPayoffSimulator } from '@/components/EarlyPayoffSimulator';
import { AmortizationRequests } from '@/components/AmortizationRequests';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { t } from '@/i18n';
import { calculateAmortizationSchedule } from '@/lib/amortization';
import type {
  Payment,
  PaymentInsert,
  Mortgage,
  MortgageInsert,
  MortgageCondition,
  MortgageBonification,
  MortgageBonificationInsert,
  MortgageShare,
  UserRole,
  AmortizationRequest,
} from '@/types';
import {
  fetchPayments,
  fetchMortgages,
  fetchMortgageConditions,
  fetchMortgageBonifications,
  fetchMortgageShares,
  fetchAmortizationRequests,
  insertPayment,
  insertMortgage,
  insertMortgageBonification,
  removePayment,
  signIn,
  signInWithGoogle,
  signOut,
  getCurrentUser,
  onAuthStateChange,
  getCurrentUserRole,
} from '@/supabase';

type AppSection = 'auth' | 'app';
type TabValue = 'mortgage' | 'payments' | 'history' | 'schedule' | 'simulator';

export default function App() {
  const [section, setSection] = useState<AppSection>('auth');
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [mortgages, setMortgages] = useState<Mortgage[]>([]);
  const [selectedMortgageId, setSelectedMortgageId] = useState<string | null>(null);
  const [showMortgageForm, setShowMortgageForm] = useState(false);
  const [showBonificationForm, setShowBonificationForm] = useState(false);
  const [conditions, setConditions] = useState<MortgageCondition[]>([]);
  const [bonifications, setBonifications] = useState<MortgageBonification[]>(
    []
  );
  const [shares, setShares] = useState<MortgageShare[]>([]);
  const [amortizationRequests, setAmortizationRequests] = useState<
    AmortizationRequest[]
  >([]);
  const [userRole, setUserRole] = useState<UserRole>('borrower');
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingPayments, setIsLoadingPayments] = useState(false);
  const [isLoadingMortgage, setIsLoadingMortgage] = useState(false);
  const [activeTab, setActiveTab] = useState<TabValue>('mortgage');

  const mortgage = mortgages.find((m) => m.id === selectedMortgageId) ?? null;

  const loadPayments = useCallback(async (mortgageId?: string) => {
    setIsLoadingPayments(true);
    try {
      const data = await fetchPayments(mortgageId);
      setPayments(data);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : t.common.unknownError;
      toast.error(`${t.toast.loadPaymentsError}: ${message}`);
    } finally {
      setIsLoadingPayments(false);
    }
  }, []);

  const loadMortgages = useCallback(async () => {
    setIsLoadingMortgage(true);
    try {
      const [data, role] = await Promise.all([
        fetchMortgages(),
        getCurrentUserRole(),
      ]);
      setMortgages(data);
      setUserRole(role);

      // Auto-select first mortgage if none selected
      if (data.length > 0 && !selectedMortgageId) {
        setSelectedMortgageId(data[0].id);
      }
    } catch (err) {
      const message =
        err instanceof Error ? err.message : t.common.unknownError;
      toast.error(`${t.toast.loadMortgageError}: ${message}`);
    } finally {
      setIsLoadingMortgage(false);
    }
  }, [selectedMortgageId]);

  const loadMortgageDetails = useCallback(async (mortgageId: string) => {
    try {
      const [conditionsData, bonificationsData, sharesData, requestsData] =
        await Promise.all([
          fetchMortgageConditions(mortgageId),
          fetchMortgageBonifications(mortgageId),
          fetchMortgageShares(mortgageId),
          fetchAmortizationRequests(mortgageId),
        ]);
      setConditions(conditionsData);
      setBonifications(bonificationsData);
      setShares(sharesData);
      setAmortizationRequests(requestsData);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : t.common.unknownError;
      toast.error(`${t.toast.loadMortgageError}: ${message}`);
    }
  }, []);

  // Load mortgage details and payments when selected mortgage changes
  useEffect(() => {
    if (selectedMortgageId) {
      loadMortgageDetails(selectedMortgageId);
      loadPayments(selectedMortgageId);
    } else {
      setConditions([]);
      setBonifications([]);
      setShares([]);
      setAmortizationRequests([]);
      setPayments([]);
    }
  }, [selectedMortgageId, loadMortgageDetails, loadPayments]);

  useEffect(() => {
    const checkUser = async () => {
      try {
        const user = await getCurrentUser();
        if (user) {
          setSection('app');
          setUserEmail(user.email ?? null);
          await loadMortgages();
        } else {
          setSection('auth');
        }
      } finally {
        setIsLoading(false);
      }
    };

    checkUser();

    const unsubscribe = onAuthStateChange(async (authUser) => {
      if (authUser) {
        setSection('app');
        setUserEmail(authUser.email ?? null);
        await loadMortgages();
      } else {
        setSection('auth');
        setUserEmail(null);
        setPayments([]);
        setMortgages([]);
        setSelectedMortgageId(null);
        setConditions([]);
        setBonifications([]);
        setShares([]);
        setAmortizationRequests([]);
      }
    });

    return unsubscribe;
  }, [loadMortgages]);

  const handleLogin = async (email: string, password: string) => {
    setIsLoading(true);
    try {
      const { error } = await signIn(email, password);
      if (error) {
        toast.error(error);
      } else {
        toast.success(t.toast.loginSuccess);
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    const { error } = await signInWithGoogle();
    if (error) {
      toast.error(error);
    }
  };

  const handleLogout = async () => {
    const { error } = await signOut();
    if (error) {
      toast.error(error);
    } else {
      toast.success(t.toast.logoutSuccess);
    }
  };

  const handleAddPayment = async (payment: PaymentInsert) => {
    try {
      await insertPayment(payment);
      toast.success(t.toast.paymentAdded);
      if (selectedMortgageId) {
        await loadPayments(selectedMortgageId);
      }
    } catch (err) {
      const message =
        err instanceof Error ? err.message : t.common.unknownError;
      toast.error(`${t.common.error}: ${message}`);
    }
  };

  const handleDeletePayment = async (id: string) => {
    try {
      await removePayment(id);
      toast.success(t.toast.paymentDeleted);
      if (selectedMortgageId) {
        await loadPayments(selectedMortgageId);
      }
    } catch (err) {
      const message =
        err instanceof Error ? err.message : t.common.unknownError;
      toast.error(`${t.common.error}: ${message}`);
    }
  };

  const handleCreateMortgage = async (mortgageData: MortgageInsert) => {
    try {
      const newMortgage = await insertMortgage(mortgageData);
      toast.success('Hipoteca creada');
      setShowMortgageForm(false);
      await loadMortgages();
      setSelectedMortgageId(newMortgage.id);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : t.common.unknownError;
      toast.error(`${t.common.error}: ${message}`);
    }
  };

  const handleSelectMortgage = (mortgageId: string) => {
    setSelectedMortgageId(mortgageId);
  };

  const handleCreateBonification = async (
    bonification: MortgageBonificationInsert
  ) => {
    try {
      await insertMortgageBonification(bonification);
      toast.success('Bonificación añadida');
      setShowBonificationForm(false);
      if (selectedMortgageId) {
        await loadMortgageDetails(selectedMortgageId);
      }
    } catch (err) {
      const message =
        err instanceof Error ? err.message : t.common.unknownError;
      toast.error(`${t.common.error}: ${message}`);
    }
  };

  const handleRefreshMortgage = async () => {
    if (selectedMortgageId) {
      await loadMortgageDetails(selectedMortgageId);
    }
  };

  if (isLoading && section === 'auth') {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <p className="text-muted-foreground">{t.common.loading}</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <Toaster position="top-right" richColors />

      <header className="border-b">
        <div className="container mx-auto px-4 py-3 sm:py-4 flex items-center justify-between gap-2">
          <h1 className="text-lg sm:text-2xl font-bold truncate">
            {t.app.title}
          </h1>
          <div className="flex items-center gap-2 sm:gap-4 flex-shrink-0">
            {section === 'app' && userEmail && (
              <>
                <MortgageSelector
                  mortgages={mortgages}
                  selectedMortgageId={selectedMortgageId}
                  onSelectMortgage={handleSelectMortgage}
                  onCreateMortgage={() => setShowMortgageForm(true)}
                />
                <span className="text-xs sm:text-sm text-muted-foreground hidden lg:inline">
                  {userEmail}
                </span>
                <Button variant="outline" size="sm" onClick={handleLogout}>
                  {t.app.logout}
                </Button>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="container mx-auto px-4 py-8">
        {section === 'auth' && (
          <AuthSection
            onLogin={handleLogin}
            onGoogleLogin={handleGoogleLogin}
            isLoading={isLoading}
          />
        )}

        {section === 'app' && showMortgageForm && (
          <MortgageForm
            onSubmit={handleCreateMortgage}
            onCancel={() => setShowMortgageForm(false)}
          />
        )}

        {section === 'app' && showBonificationForm && selectedMortgageId && (
          <BonificationForm
            mortgageId={selectedMortgageId}
            onSubmit={handleCreateBonification}
            onCancel={() => setShowBonificationForm(false)}
          />
        )}

        {section === 'app' && !showMortgageForm && !showBonificationForm && (
          <Tabs
            value={activeTab}
            onValueChange={(value) => setActiveTab(value as TabValue)}
            className="space-y-6"
          >
            {/* Mobile: Select dropdown for tabs */}
            <div className="sm:hidden">
              <Select
                value={activeTab}
                onValueChange={(value) => setActiveTab(value as TabValue)}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="mortgage">{t.app.tabMortgage}</SelectItem>
                  <SelectItem value="payments">{t.app.tabPayments}</SelectItem>
                  <SelectItem value="history">{t.app.tabHistory}</SelectItem>
                  <SelectItem value="schedule">{t.app.tabSchedule}</SelectItem>
                  <SelectItem value="simulator">
                    {t.app.tabSimulator}
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* Desktop: TabsList */}
            <TabsList className="hidden sm:grid w-full grid-cols-5 max-w-2xl">
              <TabsTrigger value="mortgage">{t.app.tabMortgage}</TabsTrigger>
              <TabsTrigger value="payments">{t.app.tabPayments}</TabsTrigger>
              <TabsTrigger value="history">{t.app.tabHistory}</TabsTrigger>
              <TabsTrigger value="schedule">{t.app.tabSchedule}</TabsTrigger>
              <TabsTrigger value="simulator">{t.app.tabSimulator}</TabsTrigger>
            </TabsList>

            <TabsContent value="mortgage" className="space-y-6">
              <MortgageInfo
                mortgage={mortgage}
                payments={payments}
                conditions={conditions}
                bonifications={bonifications}
                shares={shares}
                userRole={userRole}
                isLoading={isLoadingMortgage}
                onNewPayment={() => setActiveTab('payments')}
                onAddBonification={() => setShowBonificationForm(true)}
              />
            </TabsContent>

            <TabsContent value="payments" className="space-y-6">
              <PaymentForm
                mortgageId={selectedMortgageId}
                onAddPayment={handleAddPayment}
                suggestedAmount={
                  mortgage
                    ? (() => {
                        const schedule = calculateAmortizationSchedule(
                          mortgage,
                          conditions,
                          bonifications
                        );
                        const nextPaymentNumber = payments.length + 1;
                        const nextPayment = schedule.find(
                          (p) => p.paymentNumber === nextPaymentNumber
                        );
                        return nextPayment?.totalPayment;
                      })()
                    : undefined
                }
              />
            </TabsContent>

            <TabsContent value="history" className="space-y-6">
              <PaymentsList
                payments={payments}
                onDeletePayment={handleDeletePayment}
                isLoading={isLoadingPayments}
              />
            </TabsContent>

            <TabsContent value="schedule" className="space-y-6">
              <AmortizationSchedule
                mortgage={mortgage}
                conditions={conditions}
                bonifications={bonifications}
                payments={payments}
                isLoading={isLoadingMortgage}
              />
            </TabsContent>

            <TabsContent value="simulator" className="space-y-6">
              {/* Lender sees approval panel */}
              {userRole === 'lender' && (
                <AmortizationRequests
                  requests={amortizationRequests}
                  shares={shares}
                  onRequestUpdated={handleRefreshMortgage}
                />
              )}
              <EarlyPayoffSimulator
                mortgage={mortgage}
                conditions={conditions}
                bonifications={bonifications}
                shares={shares}
                userRole={userRole}
                currentPaymentsMade={payments.length}
                pendingRequests={amortizationRequests}
                onAmortizationRecorded={handleRefreshMortgage}
              />
            </TabsContent>
          </Tabs>
        )}
      </main>
    </div>
  );
}
