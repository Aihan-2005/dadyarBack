import mongoose from "mongoose";

import {
  Database,
} from "../config/db";

import {
  SUBSCRIPTION_DAY_DURATION_IN_MS,
} from "../constants/lawyerSubscription.constants";

import {
  SUBSCRIPTION_FEATURES,
} from "../constants/subscription.constants";

import LawyerModel from "../models/lawyer.model";

import {
  PaymentModel,
} from "../models/payment.model";

import {
  LawyerRepository,
} from "../repositories/lawyer.repository";

import {
  LawyerSubscriptionRepository,
} from "../repositories/lawyerSubscription.repository";

import {
  SubscriptionSettingsRepository,
} from "../repositories/subscriptionSettings.repository";


type BackfillOutcome =
  | "CREATED"
  | "HAS_SUBSCRIPTION"
  | "HAS_ACTIVE_PAYMENT"
  | "LAWYER_MISSING";


interface BackfillStats {
  scanned:
    number;

  created:
    number;

  skippedSubscription:
    number;

  skippedPayment:
    number;

  missingLawyer:
    number;
}


const isDryRun =
  process.argv.includes(
    "--dry-run",
  );


const lawyerRepository =
  new LawyerRepository();


const subscriptionRepository =
  new LawyerSubscriptionRepository();


const settingsRepository =
  new SubscriptionSettingsRepository();


async function hasBlockingPayment(
  lawyerId:
    string,

  session?:
    mongoose.ClientSession,
): Promise<boolean> {
  const query =
    PaymentModel.exists({
      lawyerId:

        new mongoose.Types.ObjectId(
          lawyerId,
        ),

      status: {
        $in: [
          "PENDING",
          "PAID",
        ],
      },
    });


  if (
    session
  ) {
    query.session(
      session,
    );
  }


  return Boolean(
    await query.exec(),
  );
}




async function inspectLawyer(
  lawyerId:
    string,
): Promise<BackfillOutcome> {
  const hasSubscription =
    await subscriptionRepository
      .hasAnyByLawyerId(
        lawyerId,
      );


  if (
    hasSubscription
  ) {
    return "HAS_SUBSCRIPTION";
  }


  if (
    await hasBlockingPayment(
      lawyerId,
    )
  ) {
    return "HAS_ACTIVE_PAYMENT";
  }


  return "CREATED";
}



async function backfillLawyer(
  lawyerId:
    string,

  trialDays:
    number,

  rolloutStartedAt:
    Date,
): Promise<BackfillOutcome> {
  const session =
    await mongoose
      .startSession();


  try {
    const outcome =
      await session
        .withTransaction(
          async () => {
            const lawyer =
              await lawyerRepository
                .acquireSubscriptionWriteGuard(
                  lawyerId,

                  session,
                );


            if (
              !lawyer
            ) {
              return "LAWYER_MISSING" as const;
            }


            
            const hasSubscription =
              await subscriptionRepository
                .hasAnyByLawyerId(
                  lawyerId,

                  session,
                );


            if (
              hasSubscription
            ) {
              return "HAS_SUBSCRIPTION" as const;
            }


         
            
            if (
              await hasBlockingPayment(
                lawyerId,

                session,
              )
            ) {
              return "HAS_ACTIVE_PAYMENT" as const;
            }


            const startsAt =
              new Date(
                rolloutStartedAt,
              );


            const endsAt =
              new Date(
                startsAt.getTime() +
                  trialDays *
                    SUBSCRIPTION_DAY_DURATION_IN_MS,
              );


            await subscriptionRepository
              .createSubscription(
                {
                  lawyerId:
                    lawyer._id,

                  planId:
                    null,

                  planSnapshot: {
                    title:
                      "دوره رایگان دادیار",

                    description:
                      "دوره استفاده رایگان اولیه برای شروع کار با دادیار.",

                    tier:
                      "TRIAL",

                    tags: [
                      "رایگان",
                    ],

                    durationDays:
                      trialDays,

               
                      
                    durationMonths:
                      trialDays /
                      30,

                    price:
                      0,

                    discountPercent:
                      0,

                    features: [
                      ...SUBSCRIPTION_FEATURES,
                    ],
                  },

                  startsAt,

                  endsAt,

                  activationSource:
                    "TRIAL",

                  activatedByUserId:
                    null,
                },

                session,
              );


            return "CREATED" as const;
          },
        );


    return (
      outcome ??
      "LAWYER_MISSING"
    );
  } finally {
    await session
      .endSession();
  }
}


function applyOutcome(
  stats:
    BackfillStats,

  outcome:
    BackfillOutcome,
): void {
  switch (
    outcome
  ) {
    case "CREATED":
      stats.created +=
        1;

      return;


    case "HAS_SUBSCRIPTION":
      stats.skippedSubscription +=
        1;

      return;


    case "HAS_ACTIVE_PAYMENT":
      stats.skippedPayment +=
        1;

      return;


    case "LAWYER_MISSING":
      stats.missingLawyer +=
        1;

      return;
  }
}


async function runMigration():
  Promise<BackfillStats> {
  const settings =
    await settingsRepository
      .getOrCreate();


  if (
    !settings
  ) {
    throw new Error(
      "SUBSCRIPTION_SETTINGS_NOT_FOUND",
    );
  }


  const trialDays =
    settings.trialDays;


  if (
    !Number.isInteger(
      trialDays,
    ) ||
    trialDays <
      1
  ) {
    throw new Error(
      `INVALID_TRIAL_DAYS:${trialDays}`,
    );
  }



  
  const rolloutStartedAt =
    new Date();


  const stats:
    BackfillStats = {
      scanned:
        0,

      created:
        0,

      skippedSubscription:
        0,

      skippedPayment:
        0,

      missingLawyer:
        0,
    };


  const cursor =
    LawyerModel
      .find({})
      .select(
        "_id",
      )
      .lean()
      .cursor();


  for await (
    const lawyer of
      cursor
  ) {
    const lawyerId =
      lawyer._id.toString();


    stats.scanned +=
      1;


    const outcome =
      isDryRun
        ? await inspectLawyer(
            lawyerId,
          )
        : await backfillLawyer(
            lawyerId,

            trialDays,

            rolloutStartedAt,
          );


    applyOutcome(
      stats,

      outcome,
    );


    if (
      stats.scanned %
        100 ===
      0
    ) {
      console.log(
        "Legacy trial migration progress:",

        {
          ...stats,

          dryRun:
            isDryRun,
        },
      );
    }
  }


  console.log(
    "Legacy trial migration configuration:",

    {
      trialDays,

      rolloutStartedAt:
        rolloutStartedAt
          .toISOString(),

      dryRun:
        isDryRun,
    },
  );


  return stats;
}


async function main():
  Promise<void> {
  const database =
    new Database();


  try {
    await database
      .connect();


    console.log(
      isDryRun
        ? "Starting legacy lawyer trial DRY RUN..."
        : "Starting legacy lawyer trial migration...",
    );


    const result =
      await runMigration();


    console.log(
      isDryRun
        ? "Legacy lawyer trial DRY RUN completed."
        : "Legacy lawyer trial migration completed successfully.",

      result,
    );
  } finally {
    if (
      mongoose.connection
        .readyState !==
      0
    ) {
      await database
        .disconnect();
    }
  }
}


void main()
  .catch(
    (
      error:
        unknown,
    ) => {
      console.error(
        "Legacy lawyer trial migration failed:",

        error,
      );


      process.exitCode =
        1;
    },
  );


  