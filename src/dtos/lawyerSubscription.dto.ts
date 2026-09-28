import {
  SUBSCRIPTION_DAY_DURATION_IN_MS,
} from "../constants/lawyerSubscription.constants";

import type {
  LawyerSubscription,
  LawyerSubscriptionStatus,
} from "../interfaces/lawyerSubscription.interface";


export function getLawyerSubscriptionStatus(
  subscription:
    Pick<
      LawyerSubscription,
      "endsAt" |
      "cancelledAt"
    >,

  now =
    new Date(),
): LawyerSubscriptionStatus {
  if (
    subscription.cancelledAt
  ) {
    return "CANCELLED";
  }


  if (
    subscription.endsAt <=
    now
  ) {
    return "EXPIRED";
  }


  return "ACTIVE";
}


export function getLawyerSubscriptionRemainingDays(
  subscription:
    Pick<
      LawyerSubscription,
      "endsAt" |
      "cancelledAt"
    >,

  now =
    new Date(),
): number {
  const status =
    getLawyerSubscriptionStatus(
      subscription,

      now,
    );


  if (
    status !==
    "ACTIVE"
  ) {
    return 0;
  }


  const remainingMs =
    subscription.endsAt.getTime() -
    now.getTime();


  if (
    remainingMs <=
    0
  ) {
    return 0;
  }


  return Math.ceil(
    remainingMs /
      SUBSCRIPTION_DAY_DURATION_IN_MS,
  );
}


export function toLawyerSubscriptionDTO(
  subscription:
    LawyerSubscription,

  now =
    new Date(),
) {
  const status =
    getLawyerSubscriptionStatus(
      subscription,

      now,
    );


  return {
    ...subscription,

    status,

    remainingDays:
      getLawyerSubscriptionRemainingDays(
        subscription,

        now,
      ),
  };
}