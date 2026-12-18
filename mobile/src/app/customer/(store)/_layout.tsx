import { Stack } from 'expo-router';
import { useState } from 'react';

import CustomerHeader from '@/components/customer-header';
import CustomerBottom from '@/components/customer-bottom';
import { CustomerToastProvider } from '@/components/customer-toast';
import AIChatbotMultiAgent from '@/components/ai-chatbot-multi-agent';
import { ProductCompareProvider } from '@/components/product-compare-provider';
import { StoreScrollToTopProvider } from '@/components/store-scroll-to-top';

export default function StoreLayout() {
  const [bottomHeight, setBottomHeight] = useState(0);

  return (
    <CustomerToastProvider>
      <ProductCompareProvider>
        <StoreScrollToTopProvider bottomOffset={bottomHeight}>
          <CustomerHeader>
            <Stack screenOptions={{ headerShown: false }} />
            <CustomerBottom
              onLayout={(event) =>
                setBottomHeight(event.nativeEvent.layout.height)
              }
            />
          </CustomerHeader>
          <AIChatbotMultiAgent bottomOffset={bottomHeight} />
        </StoreScrollToTopProvider>
      </ProductCompareProvider>
    </CustomerToastProvider>
  );
}
