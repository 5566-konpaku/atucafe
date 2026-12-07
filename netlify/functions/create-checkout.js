const Stripe = require('stripe');

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, body: 'Method Not Allowed' };
  }

  try {
    const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
    const { bookingId, title, amount, paymentMethod, customerEmail } = JSON.parse(event.body);
    const origin = event.headers.origin || 'https://stacafe.netlify.app';

    const methodTypes = paymentMethod === 'paypay' ? ['paypay', 'card'] : ['card'];

    const session = await stripe.checkout.sessions.create({
      payment_method_types: methodTypes,
      customer_email: customerEmail,
      line_items: [
        {
          price_data: {
            currency: 'jpy',
            product_data: {
              name: title,
              description: `スタカフェ家庭教師マッチング予約ID: ${bookingId}`,
            },
            unit_amount: amount,
          },
          quantity: 1,
        },
      ],
      mode: 'payment',
      success_url: `${origin}/?payment=success&booking_id=${bookingId}`,
      cancel_url: `${origin}/?payment=cancel&booking_id=${bookingId}`,
      metadata: { bookingId },
    });

    return {
      statusCode: 200,
      body: JSON.stringify({ url: session.url, sessionId: session.id }),
    };
  } catch (error) {
    return {
      statusCode: 500,
      body: JSON.stringify({ error: error.message }),
    };
  }
};
