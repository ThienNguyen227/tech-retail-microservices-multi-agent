import { Stack } from 'expo-router';
import { useState } from 'react';

import CustomerHeader from '@/components/customer-header';
import CustomerBottom from '@/components/customer-bottom';
import { CustomerToastProvider } from '@/components/customer-toast';
import AIChatbox from '@/components/ai-chatbox';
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
          <AIChatbox bottomOffset={bottomHeight} />
        </StoreScrollToTopProvider>
      </ProductCompareProvider>
    </CustomerToastProvider>
  );
}
