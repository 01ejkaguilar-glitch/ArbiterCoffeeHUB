<?php

namespace Tests\Unit\Services\Payment;

use App\Services\Payment\GCashPaymentGateway;
use Illuminate\Support\Facades\Http;
use PHPUnit\Framework\Attributes\Test;
use Tests\TestCase;

class GCashPaymentGatewayTest extends TestCase
{
    private function configureGcash(): void
    {
        config([
            'services.gcash.api_url' => 'https://api.gcash.com/v1',
            'services.gcash.api_key' => 'test-api-key',
            'services.gcash.merchant_id' => 'test-merchant-id',
            'services.gcash.webhook_secret' => 'test-webhook-secret',
            'app.frontend_url' => 'https://frontend.test',
            'app.url' => 'https://backend.test',
        ]);
    }

    #[Test]
    public function it_returns_correct_gateway_name()
    {
        $gateway = new GCashPaymentGateway();
        $this->assertEquals('gcash', $gateway->getGatewayName());
    }

    #[Test]
    public function it_returns_correct_supported_currencies()
    {
        $gateway = new GCashPaymentGateway();
        $this->assertEquals(['PHP'], $gateway->getSupportedCurrencies());
    }

    #[Test]
    public function it_checks_if_currency_is_supported()
    {
        $gateway = new GCashPaymentGateway();
        $this->assertTrue($gateway->supportsCurrency('PHP'));
        $this->assertFalse($gateway->supportsCurrency('USD'));
        $this->assertFalse($gateway->supportsCurrency('EUR'));
    }

    #[Test]
    public function it_returns_minimum_amount()
    {
        $gateway = new GCashPaymentGateway();
        $this->assertEquals(1.00, $gateway->getMinimumAmount('PHP'));
    }

    #[Test]
    public function it_creates_payment_successfully()
    {
        $this->configureGcash();

        Http::fake([
            '*/payments' => Http::response([
                'transaction_id' => 'txn_123',
                'id' => 'pay_123',
                'status' => 'paid',
                'payment_url' => 'https://gcash.com/pay/txn_123',
                'checkout_url' => 'https://gcash.com/checkout/txn_123',
            ], 200),
        ]);

        $gateway = new GCashPaymentGateway();
        $result = $gateway->createPayment([
            'amount' => 100.00,
            'currency' => 'PHP',
            'description' => 'Test payment',
            'customer_email' => 'test@example.com',
            'order_id' => 'order_123',
            'metadata' => ['test' => 'data'],
        ]);

        $this->assertTrue($result['success']);
        $this->assertEquals('completed', $result['status']); // Mapped from 'paid'
        $this->assertEquals('txn_123', $result['transaction_id']);
        $this->assertEquals(100.00, $result['amount']);
        $this->assertEquals('PHP', $result['currency']);
        $this->assertEquals('Payment created successfully', $result['message']);
    }

    #[Test]
    public function it_handles_payment_creation_failure()
    {
        $this->configureGcash();

        Http::fake([
            '*/payments' => Http::response([
                'message' => 'Insufficient funds',
            ], 400),
        ]);

        $gateway = new GCashPaymentGateway();
        $result = $gateway->createPayment([
            'amount' => 100.00,
            'currency' => 'PHP',
            'order_id' => 'order_123',
        ]);

        $this->assertFalse($result['success']);
        $this->assertEquals('failed', $result['status']);
        $this->assertNull($result['transaction_id']);
        $this->assertEquals('Insufficient funds', $result['message']);
    }

    #[Test]
    public function it_verifies_payment_successfully()
    {
        $this->configureGcash();

        Http::fake([
            '*/payments/txn_123' => Http::response([
                'transaction_id' => 'txn_123',
                'id' => 'pay_123',
                'status' => 'paid',
                'amount' => 100.00,
                'currency' => 'PHP',
                'paid_at' => '2023-01-01T10:00:00Z',
                'metadata' => ['order_id' => 'order_123'],
            ], 200),
        ]);

        $gateway = new GCashPaymentGateway();
        $result = $gateway->verifyPayment('txn_123');

        $this->assertTrue($result['success']);
        $this->assertEquals('completed', $result['status']); // Mapped from 'paid'
        $this->assertEquals(100.00, $result['amount']);
        $this->assertEquals('PHP', $result['currency']);
        $this->assertEquals('txn_123', $result['transaction_id']);
        $this->assertEquals('2023-01-01T10:00:00Z', $result['paid_at']);
    }

    #[Test]
    public function it_handles_payment_verification_failure()
    {
        $this->configureGcash();

        Http::fake([
            '*/payments/txn_123' => Http::response([
                'message' => 'Payment not found',
            ], 404),
        ]);

        $gateway = new GCashPaymentGateway();
        $result = $gateway->verifyPayment('txn_123');

        $this->assertFalse($result['success']);
        $this->assertEquals('failed', $result['status']);
        $this->assertEquals(0, $result['amount']);
        $this->assertEquals('PHP', $result['currency']);
        $this->assertEquals('txn_123', $result['transaction_id']);
        $this->assertNull($result['paid_at']);
    }

    #[Test]
    public function it_processes_refund_successfully()
    {
        $this->configureGcash();

        Http::fake([
            '*/refunds' => Http::response([
                'refund_id' => 'refund_123',
                'id' => 'ref_123',
                'status' => 'completed',
                'amount' => 50.00,
            ], 200),
        ]);

        $gateway = new GCashPaymentGateway();
        $result = $gateway->refundPayment('txn_123', 50.00, 'Customer requested refund');

        $this->assertTrue($result['success']);
        $this->assertEquals('refund_123', $result['refund_id']);
        $this->assertEquals('completed', $result['status']);
        $this->assertEquals(50.00, $result['amount']);
        $this->assertEquals('Refund initiated successfully', $result['message']);
    }

    #[Test]
    public function it_handles_refund_failure()
    {
        $this->configureGcash();

        Http::fake([
            '*/refunds' => Http::response([
                'message' => 'Refund not allowed',
            ], 400),
        ]);

        $gateway = new GCashPaymentGateway();
        $result = $gateway->refundPayment('txn_123', 50.00);

        $this->assertFalse($result['success']);
        $this->assertNull($result['refund_id']);
        $this->assertEquals('failed', $result['status']);
        $this->assertEquals(0, $result['amount']);
        $this->assertEquals('Refund not allowed', $result['message']);
    }

    #[Test]
    public function it_cancels_payment_successfully()
    {
        $this->configureGcash();

        Http::fake([
            '*/payments/txn_123/cancel' => Http::response([
                'message' => 'Payment cancelled',
            ], 200),
        ]);

        $gateway = new GCashPaymentGateway();
        $result = $gateway->cancelPayment('txn_123');

        $this->assertTrue($result['success']);
        $this->assertEquals('cancelled', $result['status']);
        $this->assertEquals('Payment cancelled successfully', $result['message']);
    }

    #[Test]
    public function it_handles_payment_cancellation_failure()
    {
        $this->configureGcash();

        Http::fake([
            '*/payments/txn_123/cancel' => Http::response([
                'message' => 'Cannot cancel paid payment',
            ], 400),
        ]);

        $gateway = new GCashPaymentGateway();
        $result = $gateway->cancelPayment('txn_123');

        $this->assertFalse($result['success']);
        $this->assertEquals('failed', $result['status']);
        $this->assertEquals('Cannot cancel paid payment', $result['message']);
    }

    #[Test]
    public function it_verifies_webhook_signature()
    {
        $this->configureGcash();

        $gateway = new GCashPaymentGateway();
        $payload = '{"test":"data"}';
        $signature = hash_hmac('sha256', $payload, 'test-webhook-secret');

        $this->assertTrue($gateway->verifyWebhookSignature($payload, $signature));
    }

    #[Test]
    public function it_rejects_invalid_webhook_signature()
    {
        $this->configureGcash();

        $gateway = new GCashPaymentGateway();
        $payload = '{"test":"data"}';
        $invalidSignature = 'invalid_signature';

        $this->assertFalse($gateway->verifyWebhookSignature($payload, $invalidSignature));
    }

    #[Test]
    public function it_parses_webhook_payload()
    {
        $this->configureGcash();

        $gateway = new GCashPaymentGateway();
        $payload = json_encode([
            'event_type' => 'payment.success',
            'transaction_id' => 'txn_123',
            'status' => 'paid',
            'amount' => 100.00,
            'metadata' => ['order_id' => 'order_123'],
        ]);

        $result = $gateway->parseWebhook($payload);

        $this->assertEquals('payment.completed', $result['event_type']); // Mapped
        $this->assertEquals('txn_123', $result['transaction_id']);
        $this->assertEquals('completed', $result['status']); // Mapped from 'paid'
        $this->assertEquals(100.00, $result['amount']);
        $this->assertEquals(['order_id' => 'order_123'], $result['metadata']);
        $this->assertEquals('payment.success', $result['raw_event_type']);
    }

    #[Test]
    public function it_returns_unknown_for_unparseable_webhook()
    {
        $this->configureGcash();

        $gateway = new GCashPaymentGateway();
        $payload = 'invalid json';

        $result = $gateway->parseWebhook($payload);

        $this->assertEquals('unknown', $result['event_type']);
        $this->assertNull($result['transaction_id']);
        $this->assertEquals('pending', $result['status']);
        $this->assertEquals(0, $result['amount']);
        $this->assertEquals([], $result['metadata']);
    }
}
