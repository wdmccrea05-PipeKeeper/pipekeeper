import React, { useState, useEffect } from 'react';
import { useCurrentUser } from '@/components/hooks/useCurrentUser';
import { useTranslation } from '@/components/i18n/safeTranslation';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { createPageUrl } from '@/components/utils/createPageUrl';
import { BookOpen, MessageSquare, AlertCircle, Search, Mail, ExternalLink, Lightbulb } from 'lucide-react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import TutorialSelector from '@/components/help/TutorialSelector';
import DocumentationSearch from '@/components/help/DocumentationSearch';
import SelfDiagnosticPanel from '@/components/help/SelfDiagnosticPanel';
import AiHelpAssistant from '@/components/help/AiHelpAssistant';
import ProductHelpUpdates from "@/components/help/ProductHelpUpdates";
import BeginnerGuide from '@/components/help/BeginnerGuide';
import {BEGINNER_GUIDES, beginnerModules} from '@/components/help/beginnerGuides';
import {useEnabledModules} from '@/components/hooks/useEnabledModules';

export default function HelpCenter() {
  const { t } = useTranslation();
  const { user, authAccount, subscription } = useCurrentUser();
  const navigate=useNavigate(), location=useLocation(), requested=new URLSearchParams(location.search).get('beginner'), articleId=new URLSearchParams(location.search).get('article');
  const {enabled,isLoading:modulesLoading}=useEnabledModules();
  const guides=beginnerModules(enabled);
  const [activeTab, setActiveTab] = useState(()=>requested?'beginners':'tutorials');
  const [eventArticle,setEventArticle]=useState(null);
  useEffect(()=>{const handle=e=>{if(e.detail?.id){setEventArticle(e.detail.id);setActiveTab('tutorials');}};window.addEventListener('help:navigate',handle);return()=>window.removeEventListener('help:navigate',handle);},[]);
  const [guide,setGuide]=useState(requested);
  useEffect(()=>{if(requested){setActiveTab('beginners');setGuide(requested);}else if(articleId){setEventArticle(null);setActiveTab('tutorials');}},[requested,articleId]);
  const activeGuide=guides.includes(guide)?guide:guides[0];

  return (
    <div className="ck-help-detail rounded-2xl">
      <div className="max-w-[1000px] mx-auto px-4 py-6 sm:py-10">
        {/* Contact Support Banner — always at top */}
        <div
          className="rounded-2xl p-5 mb-8 flex flex-col sm:flex-row items-start sm:items-center gap-4 justify-between"
          style={{
            background: "linear-gradient(135deg, rgba(163,92,92,0.18), rgba(139,58,58,0.12))",
            border: "1px solid rgba(163,92,92,0.35)",
          }}
        >
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0" style={{ background: "rgba(163,92,92,0.2)", border: "1px solid rgba(163,92,92,0.35)" }}>
              <Mail className="w-5 h-5" style={{ color: "#d4857a" }} />
            </div>
            <div>
              <div className="text-base font-semibold text-[#F5F1E7]">{t("helpCenterAdditional.item1")}</div>
              <div className="text-sm text-[#D7C9B2]/75 mt-0.5">
                {t("helpCenterAdditional.item2")}{" "}
                <a
                  href="mailto:admin@pipekeeperapp.com"
                  className="underline font-medium hover:opacity-80 transition-opacity"
                  style={{ color: "#d4a574" }}
                >
                  {t("helpCenterAdditional.item3")}
                </a>
              </div>
            </div>
          </div>
          <a
            href="/support"
            className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold flex-shrink-0 hover:opacity-90 transition-opacity"
            style={{ background: "rgba(163,92,92,0.85)", color: "#fff", border: "1px solid rgba(163,92,92,0.5)" }}
          >
            <ExternalLink className="w-4 h-4" />
            {t("helpCenterAdditional.item4")}
          </a>
        </div>

        {/* Header */}
        <div className="mb-8 text-center">
          <h1 className="text-2xl sm:text-4xl font-bold text-[#F5F1E7] mb-2">
            {t('help.center', 'Help Center')}
          </h1>
          <p className="text-[#D7C9B2]/80 mb-6">
            {t('help.centerDesc', 'Tutorials, documentation, and support for CollectionKeeper')}
          </p>

          {/* Quick Search */}
          <div className="max-w-md mx-auto mb-8">
            <DocumentationSearch />
          </div>
        </div>

        {/* Main Content Tabs */}
        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
          <TabsList className="flex w-full overflow-x-auto justify-start mb-8 bg-[rgba(20,15,10,0.5)] border border-[rgba(180,140,75,0.15)]">
            <TabsTrigger value="beginners" className="gap-2 shrink-0"><BookOpen className="w-4 h-4"/><span>{t("beginner.tab","Beginner guides")}</span></TabsTrigger>
            <TabsTrigger value="tutorials" aria-label={t("help.tutorials","Tutorials")} className="gap-2">
              <BookOpen className="w-4 h-4" />
              <span className="hidden sm:inline">{t('help.tutorials', 'Tutorials')}</span>
            </TabsTrigger>
            <TabsTrigger value="search" aria-label={t("help.search","Search")} className="gap-2">
              <Search className="w-4 h-4" />
              <span className="hidden sm:inline">{t('help.search', 'Search')}</span>
            </TabsTrigger>
            <TabsTrigger value="ai" aria-label={t("help.ai","AI Help")} className="gap-2">
              <MessageSquare className="w-4 h-4" />
              <span className="hidden sm:inline">{t('help.ai', 'AI Help')}</span>
            </TabsTrigger>
            <TabsTrigger value="tips" aria-label={t("helpCenterAdditional.item5")} className="gap-2">
              <Lightbulb className="w-4 h-4" />
              <span className="hidden sm:inline">{t("helpCenterAdditional.item5")}</span>
            </TabsTrigger>
            <TabsTrigger value="diagnostic" aria-label={t("help.diagnostic","Diagnostic")} className="gap-2">
              <AlertCircle className="w-4 h-4" />
              <span className="hidden sm:inline">{t('help.diagnostic', 'Diagnostic')}</span>
            </TabsTrigger>
          </TabsList>

          <TabsContent value="beginners" className="space-y-4 min-w-0">
            <h2 className="text-xl font-bold text-[#F5F1E7]">{t("beginner.tab","Beginner guides")}</h2>
            <p className="text-sm text-[#D7C9B2]">{t('beginner.guideIntro','Learn collection terminology and explore the tools in your enabled modules. These guides are optional and can be revisited at any time.')}</p>
            {modulesLoading?<p className="text-[#D7C9B2]">{t('beginner.loadingModules','Loading your modules…')}</p>:guides.length?<><div className="grid grid-cols-1 sm:grid-cols-2 gap-2">{guides.map(m=><button type="button" key={m} aria-pressed={activeGuide===m} onClick={()=>{setGuide(m);const params=new URLSearchParams(location.search);params.set('beginner',m);params.delete('article');navigate({pathname:location.pathname,search:'?'+params.toString()},{replace:true});}} className={'text-left rounded-xl border p-3 min-h-11 text-[#F5F1E7] '+(m===activeGuide?'border-[#d4a574] bg-[#b48c4b]/20':'border-[#b48c4b]/30')}>{t('beginner.'+m+'.title',BEGINNER_GUIDES[m].title)}</button>)}</div>{guide&&!guides.includes(guide)&&<p className="text-amber-200 text-sm">{t('beginner.notEnabled','That module is not enabled. Choose an available module below or manage modules in Profile.')}</p>}<BeginnerGuide key={activeGuide+':'+(authAccount?.id||authAccount?.email||'guest')} module={activeGuide} account={authAccount}/></>:<p className="text-[#D7C9B2]">{t('beginner.enableModule','Enable a collection module in Profile to open its guided checklist.')} <Link className="underline" to="/Profile">{t('nav.profile','Profile')}</Link></p>}
          </TabsContent>
          {/* Tutorials Tab */}
          <TabsContent value="tutorials" className="space-y-6">
            <Card className="border-[rgba(180,140,75,0.15)] bg-gradient-to-br from-[#34383a] to-[#292c2e]">
              <CardHeader>
                <CardTitle className="text-[#F5F1E7]">
                  {t('help.moduleAwareTutorials', 'Module-Specific Tutorials')}
                </CardTitle>
              </CardHeader>
              <CardContent>
                {user ? (
                  <TutorialSelector user={user} subscription={subscription} initialArticleId={eventArticle||articleId}/>
                ) : (
                  <p className="text-[#D7C9B2]/70">
                    {t('help.loginForTutorials', 'Sign in to access personalized tutorials')}
                  </p>
                )}
              </CardContent>
            </Card>

            <Card className="border-[rgba(180,140,75,0.15)] bg-gradient-to-br from-[#34383a] to-[#292c2e]">
              <CardHeader>
                <CardTitle className="text-[#F5F1E7]">
                  {t('help.quickLinks', 'Quick Links')}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <Link to={createPageUrl('HowTo')}>
                  <Button variant="outline" className="w-full justify-start">
                    <BookOpen className="w-4 h-4 mr-2" />
                    {t('help.howToGuides', 'How-To Guides')}
                  </Button>
                </Link>
                <Link to={createPageUrl('FAQFull')}>
                  <Button variant="outline" className="w-full justify-start">
                    <MessageSquare className="w-4 h-4 mr-2" />
                    {t('help.faq')}
                  </Button>
                </Link>
                <Link to={createPageUrl('TroubleshootingFull')}>
                  <Button variant="outline" className="w-full justify-start">
                    <AlertCircle className="w-4 h-4 mr-2" />
                    {t('help.troubleshooting')}
                  </Button>
                </Link>
                <a href="/ReferralDashboard">
                  <Button variant="outline" className="w-full justify-start">
                    <Mail className="w-4 h-4 mr-2" />
                    {t('help.referralProgram', 'Referral Program')}
                  </Button>
                </a>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Search Tab */}
          <TabsContent value="search" className="space-y-6">
            <Card className="border-[rgba(180,140,75,0.15)] bg-gradient-to-br from-[#34383a] to-[#292c2e]">
              <CardHeader>
                <CardTitle className="text-[#F5F1E7]">
                  {t('help.searchDocumentation', 'Search Documentation')}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <DocumentationSearch fullPage />
                <p className="text-xs text-[#D7C9B2]/50 mt-3">
                  {t('help.searchTip', 'Search across tutorials, features, and how-to guides')}
                </p>
              </CardContent>
            </Card>
          </TabsContent>

          {/* AI Help Tab */}
          <TabsContent value="ai" className="space-y-6">
            <Card className="border-[rgba(180,140,75,0.15)] bg-gradient-to-br from-[#34383a] to-[#292c2e]">
              <CardHeader>
                <CardTitle className="text-[#F5F1E7]">
                  {t('help.aiAssistant', 'AI Help Assistant')}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <AiHelpAssistant />
              </CardContent>
            </Card>
          </TabsContent>

          {/* Tips & Tricks Tab */}
          <TabsContent value="tips" className="space-y-6 text-[#F5F1E7]">
            <ProductHelpUpdates mode="howto"/>
            <Card className="border-[rgba(180,140,75,0.15)] bg-gradient-to-br from-[#34383a] to-[#292c2e]">
              <CardHeader>
                <CardTitle className="text-[#F5F1E7] flex items-center gap-2">
                  <Lightbulb className="w-5 h-5" /> {t("helpCenterAdditional.item6")}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-5 text-[#D7C9B2]/85">
                <p>{t("helpCenterAdditional.item7")}</p>
                <div>
                  <h3 className="font-semibold text-[#F5F1E7]">{t("helpCenterAdditional.item8")}</h3>
                  <p className="text-sm mt-1">{t("helpCenterAdditional.item9")}</p>
                  <div className="mt-2 text-sm space-y-1">
                    <p>{t("helpCenterAdditional.item10")}</p>
                    <p>{t("helpCenterAdditional.item11")}</p>
                    <p>{t("helpCenterAdditional.item12")}</p>
                    <p>{t("helpCenterAdditional.item13")}</p>
                    <p>{t("helpCenterAdditional.item14")}</p>
                  </div>
                </div>
                <div>
                  <h3 className="font-semibold text-[#F5F1E7]">{t("helpCenterAdditional.item15")}</h3>
                  <p className="text-sm mt-1">{t("helpCenterAdditional.item16")}</p>
                </div>
                <div>
                  <h3 className="font-semibold text-[#F5F1E7]">{t("helpCenterAdditional.item17")}</h3>
                  <p className="text-sm mt-1">{t("helpCenterAdditional.item18")}</p>
                </div>
                <div>
                  <h3 className="font-semibold text-[#F5F1E7]">{t("helpCenterAdditional.item19")}</h3>
                  <p className="text-sm mt-1">{t("helpCenterAdditional.item20")}</p>
                </div>
                <div>
                  <h3 className="font-semibold text-[#F5F1E7]">{t("helpCenterAdditional.item21")}</h3>
                  <p className="text-sm mt-1">{t("helpCenterAdditional.item22")}</p>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Diagnostic Tab */}
          <TabsContent value="diagnostic" className="space-y-6">
            <Card className="border-[rgba(180,140,75,0.15)] bg-gradient-to-br from-[#34383a] to-[#292c2e]">
              <CardHeader>
                <CardTitle className="text-[#F5F1E7]">
                  {t('help.systemDiagnostic', 'System Diagnostic')}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <SelfDiagnosticPanel />
                <div className="mt-6 p-4 rounded-lg bg-[rgba(100,150,200,0.05)] border border-[rgba(100,150,200,0.2)]">
                  <p className="text-sm text-[#D7C9B2]/80">
                    {t('help.diagnosticInfo', 'The diagnostic system checks for common issues like stale data, cached UI, outdated insights, and missing pairing regeneration. Run the diagnostic to identify and fix problems automatically.')}
                  </p>
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}