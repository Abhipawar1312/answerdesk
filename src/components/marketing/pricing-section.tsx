import * as React from 'react';
import { Check } from 'lucide-react';
import { PLAN_CATALOG, type PlanFeatureItem } from '@/lib/constants';

interface PricingSectionProps {
  monthlyPrice: string;
  premiumPrice: string;
  starterCta: React.ReactNode;
  proCta: React.ReactNode;
  premiumCta: React.ReactNode;
}

function renderFeatureCopy(item: PlanFeatureItem) {
  return (
    <span className="font-normal">
      {item.prefix}
      {item.emphasis && (
        <strong className="font-semibold text-foreground">{item.emphasis}</strong>
      )}
      {item.suffix}
      {item.secondaryEmphasis && (
        <strong className="font-semibold text-foreground">{item.secondaryEmphasis}</strong>
      )}
      {item.trailing}
    </span>
  );
}

/**
 * Landing page 3-tier pricing comparison: Free, Pro (Recommended), and Business (Annual).
 * Pulls plan names, features, and savings copy directly from PLAN_CATALOG in constants.ts.
 */
export function PricingSection({
  monthlyPrice,
  premiumPrice,
  starterCta,
  proCta,
  premiumCta,
}: PricingSectionProps) {
  const freePlan = PLAN_CATALOG.free;
  const proPlan = PLAN_CATALOG.pro;
  const businessPlan = PLAN_CATALOG.premium;

  const cards = [
    {
      key: freePlan.id,
      plan: freePlan,
      price: freePlan.defaultPrice,
      cta: starterCta,
      cardClassName:
        'rounded-2xl border border-border/80 bg-card p-7 flex flex-col justify-between shadow-xs hover:border-border transition-colors',
      subNoteClassName: 'mt-1.5 text-[11px] text-muted-foreground',
      badgeClassName: '',
    },
    {
      key: proPlan.id,
      plan: proPlan,
      price: monthlyPrice || proPlan.defaultPrice,
      cta: proCta,
      cardClassName:
        'relative rounded-2xl border-2 border-primary/85 bg-card p-7 flex flex-col justify-between shadow-xl shadow-primary/10 ring-1 ring-primary/15',
      subNoteClassName: 'mt-1.5 text-[11px] text-muted-foreground',
      badgeClassName:
        'rounded-full bg-muted px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground shrink-0 whitespace-nowrap',
    },
    {
      key: businessPlan.id,
      plan: businessPlan,
      price: premiumPrice || businessPlan.defaultPrice,
      cta: premiumCta,
      cardClassName:
        'rounded-2xl border border-border bg-card p-7 flex flex-col justify-between shadow-sm hover:border-foreground/30 transition-colors',
      subNoteClassName: 'mt-1.5 text-[11px] font-medium text-emerald-600 dark:text-emerald-400',
      badgeClassName:
        'rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/25 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide shrink-0 whitespace-nowrap',
    },
  ];

  return (
    <section id="pricing" className="border-t border-border/80 py-24 sm:py-32">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="mb-14 text-center max-w-xl mx-auto">
          <span className="text-xs font-semibold tracking-wider uppercase text-muted-foreground">
            Predictable Billing
          </span>
          <h2 className="mt-2 text-2xl sm:text-4xl font-bold tracking-tight text-foreground">
            Simple, transparent pricing
          </h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Start free, scale monthly with Pro, or lock in higher limits and annual savings with Business.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
          {cards.map(({ key, plan, price, cta, cardClassName, subNoteClassName, badgeClassName }) => (
            <div key={key} className={cardClassName}>
              {plan.floatingBadge && (
                <div className="absolute -top-3 right-6 rounded-full bg-primary px-3 py-0.5 text-[10px] font-semibold tracking-wider text-primary-foreground uppercase shadow-xs whitespace-nowrap">
                  {plan.floatingBadge}
                </div>
              )}

              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-base font-semibold text-foreground">{plan.name}</h3>
                  {plan.billingLabel && <span className={badgeClassName}>{plan.billingLabel}</span>}
                </div>
                <p className="mt-1 text-xs text-muted-foreground leading-relaxed">
                  {plan.description}
                </p>

                <div className="mt-6 flex items-baseline gap-1.5">
                  <span className="text-4xl font-bold tracking-tight text-foreground">{price}</span>
                  <span className="text-xs text-muted-foreground font-medium">
                    {plan.periodLabel}
                  </span>
                </div>
                <p className={subNoteClassName}>{plan.subNote}</p>

                <ul className="mt-7 space-y-3 text-xs text-muted-foreground">
                  {plan.features.map((feature, idx) => (
                    <li key={idx} className="flex items-start gap-2.5">
                      <Check className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
                      {renderFeatureCopy(feature)}
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-9">{cta}</div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
