import { test, expect, contextFor } from './fixtures'

// Follow-up 3 (B-01): the buyer starts a chat from a car page, and both sides see
// each other's messages live (Realtime) without reloading. The server rejects
// chatting with yourself and sending as someone else.
const LISTING_ID = '1a000000-0000-4000-8000-000000000001' // seller@carna.test, active, staging seed

test('buyer and seller chat in real time', async ({ browser }) => {
  const buyer = await contextFor(browser, 'buyer')
  const seller = await contextFor(browser, 'seller')
  try {
    // Seller cannot open a chat on their own listing.
    const own = await seller.client.rpc('start_listing_chat', { p_listing_id: LISTING_ID })
    expect(own.error?.message).toContain('own_listing')

    await buyer.page.goto(`/car/${LISTING_ID}`)
    await buyer.page.getByRole('button', { name: 'مراسلة' }).click()
    await expect(buyer.page).toHaveURL(/\/messages\?chat=/)
    const chatId = new URL(buyer.page.url()).searchParams.get('chat')!

    // Buyer cannot post as the seller.
    const spoof = await buyer.client.from('messages').insert({ chat_id: chatId, sender_id: seller.user.id, content: 'spoof' })
    expect(spoof.error).not.toBeNull()

    await seller.page.goto(`/messages?chat=${chatId}`)
    const sellerBox = seller.page.getByLabel('نص الرسالة')
    await expect(sellerBox).toBeVisible()
    await seller.page.waitForTimeout(1500) // let the Realtime subscription join

    const hello = `مرحبا، هل السيارة متاحة؟ ${Date.now()}`
    await buyer.page.getByLabel('نص الرسالة').fill(hello)
    await buyer.page.getByRole('button', { name: 'إرسال', exact: true }).click()
    await expect(buyer.page.getByText(hello)).toBeVisible()
    await expect(seller.page.getByText(hello)).toBeVisible({ timeout: 15_000 })

    const reply = `نعم متاحة ${Date.now()}`
    await sellerBox.fill(reply)
    await seller.page.getByRole('button', { name: 'إرسال', exact: true }).click()
    await expect(buyer.page.getByText(reply)).toBeVisible({ timeout: 15_000 })

    // The seller had the chat open, so the buyer's message is marked read on the server.
    await expect.poll(async () => {
      const { data } = await buyer.client.from('messages').select('is_read').eq('chat_id', chatId).eq('content', hello).single()
      return data?.is_read
    }).toBe(true)
  } finally {
    await buyer.context.close()
    await seller.context.close()
  }
})
