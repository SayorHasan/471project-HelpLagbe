# HelpLagbe marketplace comparison

This review covers the public customer journey. The examples are product references. They do not establish relative service quality, private operating practices or market share.

| Customer decision | Public reference | HelpLagbe implementation | Remaining gap |
|---|---|---|---|
| What work is included? | [Urban Company home cleaning](https://www.urbancompany.com/hyderabad-professional-home-cleaning-ida-kukatpally-kukatpally) describes different cleaning packages and scope. | Find Professionals shows provider-defined tiers, prices, minutes and scope. Customers can request a tier directly from a result. | Providers write their own descriptions. Common checklists for materials, exclusions and add-ons would make competing packages easier to compare. |
| Who fits my budget and schedule? | [TaskRabbit’s selection guide](https://support.taskrabbit.com/hc/en-us/articles/46260459709723-How-Do-I-Know-Which-Tasker-Is-Best-for-My-Task) highlights skill, review and price fit. | Filter by category, per-job price ceiling, experience, rating and a specific visit in Dhaka. Availability accounts for existing bookings, travel buffers, daily limits, holidays and working hours. | A search checks a window. Acceptance still requires a quotation and a fresh schedule check. Exact address and travel radius can affect eligibility. |
| How can I judge experience? | [Thumbtack’s professional directory](https://www.thumbtack.com/co/denver/turf-companies) puts reviews, profiles and estimates together. | Compare three providers, see completed jobs separately from reviews, sort by rating or review count, and request competing quotes. | A completed-job count spans all categories. Category-specific repeat hiring and response-time estimates would need enough reliable history. |
| What should I expect to pay? | [Angi’s pricing FAQ](https://www.angi.com/faq/) describes project costs and upfront pricing for eligible services. | Public search shows a per-job range from displayed listings. Customers with a category and area see the existing local median when available. Package prices are separate. | The agreement is the accepted quotation. A price guide cannot guarantee a final cost. |
| Does this work locally? | [Sheba.xyz’s customer app](https://play.google.com/store/apps/details?id=xyz.sheba.customersapp) describes category browsing, scheduled service and local payment methods. | HelpLagbe carries the service, area and Dhaka time into a request. Customers can use existing saved places, quotes and payment options. | Wallet availability depends on merchant configuration. Actual support coverage and fulfillment need operational evidence. |

## Walk through the changes

1. In a development instance, use two approved local professionals with the same category, different per-job rates and working schedules. Add one package to a profile.
2. Open **Find Professionals**, choose the category and area, then expand **Time, budget and more**. Pick a future visit during working hours. Compare the results for 30 minutes and 90 minutes when a provider has a conflicting appointment in the second hour.
3. Sort by price and set a limit. Confirm the rate belongs to the selected category. Hourly prices and package prices are different units. A package may exceed the base-rate filter.
4. Select two or three providers. Compare experience, ratings, completed jobs, areas and rates. Open a package and follow **Request package**. Review the provider, scope, budget and duration. Package duration overrides the search duration.
5. Return to search and choose **Get quotes for this job** to request competing offers. Verify the customer can review and change details before posting.

## What would demonstrate a better experience?

Use the same task and comparable provider data for each usability trial. Record time to find a suitable provider, unassisted completion, price comprehension, and the number of steps required to post. Separate mobile and desktop results. For a real pilot, also measure time to first quote, missed appointments, agreed price changes and complaint resolution time. Report the sample size and unsuccessful attempts.
